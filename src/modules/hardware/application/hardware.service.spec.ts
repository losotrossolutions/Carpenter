import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { SupplierRepository } from '../../supplier/domain/supplier.repository';
import { HardwareRepository } from '../domain/hardware.repository';
import { HardwareService } from './hardware.service';

const SUPPLIER_ID = '66666666-6666-4666-8666-666666666666';
const ID = '55555555-5555-4555-8555-555555555555';

const SLIDE = {
  id: ID,
  kind: 'slide',
  family: 'telescopica-45',
  lengthM: 0.5,
  sideClearanceM: 0.0125,
};

const USED_BY = ['f1', 'f2'].map((furnitureId) => ({
  projectId: 'p1',
  projectName: 'Cocina',
  furnitureId,
  furnitureName: `Mueble ${furnitureId}`,
}));

function duplicatedCode() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

function setup(options: {
  stored?: Record<string, unknown> | null;
  references?: number;
  writeError?: Error;
}) {
  const stored = options.stored === undefined ? SLIDE : options.stored;
  const writeResult = options.writeError
    ? jest.fn().mockRejectedValue(options.writeError)
    : jest.fn().mockResolvedValue({ id: ID });
  const hardwareRepository = {
    findById: jest.fn().mockResolvedValue(stored),
    create: writeResult,
    update: writeResult,
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const furnitureRepository = {
    countReferencingHardware: jest.fn().mockResolvedValue(options.references ?? 0),
    findReferencingHardware: jest.fn().mockResolvedValue(USED_BY),
  };
  const supplierRepository = {
    findById: jest.fn().mockResolvedValue({ id: SUPPLIER_ID }),
  };
  const service = new HardwareService(
    hardwareRepository as unknown as HardwareRepository,
    furnitureRepository as unknown as FurnitureRepository,
    supplierRepository as unknown as SupplierRepository,
  );
  return { service, hardwareRepository, furnitureRepository, supplierRepository };
}

describe('HardwareService.remove', () => {
  it('responde 409 y no borra si hay muebles que usan el herraje', async () => {
    const { service, hardwareRepository } = setup({ references: 2 });
    await expect(service.remove(ID)).rejects.toThrow(
      new ConflictException(`Hardware with id ${ID} is used by 2 furniture item(s)`),
    );
    expect(hardwareRepository.delete).not.toHaveBeenCalled();
  });

  it('consulta el uso de una corredera por su familia', async () => {
    const { service, furnitureRepository } = setup({ references: 1 });
    await expect(service.remove(ID)).rejects.toBeInstanceOf(ConflictException);
    expect(furnitureRepository.countReferencingHardware).toHaveBeenCalledWith({
      id: ID,
      kind: 'slide',
      family: 'telescopica-45',
    });
  });

  it('el 409 informa el total y los muebles que usan el herraje', async () => {
    const { service, furnitureRepository } = setup({ references: 2 });
    const error = await service.remove(ID).catch((e: ConflictException) => e);
    expect((error as ConflictException).getResponse()).toEqual({
      message: `Hardware with id ${ID} is used by 2 furniture item(s)`,
      total: 2,
      usedBy: USED_BY,
    });
    expect(furnitureRepository.findReferencingHardware).toHaveBeenCalledWith({
      id: ID,
      kind: 'slide',
      family: 'telescopica-45',
    });
  });

  it('borra el herraje si ningún mueble lo usa', async () => {
    const { service, hardwareRepository } = setup({ references: 0 });
    await service.remove(ID);
    expect(hardwareRepository.delete).toHaveBeenCalledWith(ID);
  });

  it('responde 404 si el herraje no existe', async () => {
    const { service, hardwareRepository } = setup({ stored: null });
    await expect(service.remove(ID)).rejects.toThrow(
      new NotFoundException(`Hardware with id ${ID} not found`),
    );
    expect(hardwareRepository.delete).not.toHaveBeenCalled();
  });
});

describe('HardwareService código duplicado', () => {
  it('create responde 409 si el código ya existe', async () => {
    const { service } = setup({ writeError: duplicatedCode() });
    await expect(
      service.create({ name: 'Manija', kind: 'handle', price: 10, code: 'handle-x' }),
    ).rejects.toThrow(new ConflictException('Hardware with code handle-x already exists'));
  });

  it('update responde 409 si el código ya existe', async () => {
    const { service } = setup({ writeError: duplicatedCode() });
    await expect(service.update(ID, { code: 'handle-x' })).rejects.toThrow(
      new ConflictException('Hardware with code handle-x already exists'),
    );
  });

  it('update responde 404 si el herraje no existe', async () => {
    const { service } = setup({ stored: null });
    await expect(service.update(ID, { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('HardwareService corredera', () => {
  it('create responde 400 si la corredera no trae familia', async () => {
    const { service, hardwareRepository } = setup({});
    await expect(
      service.create({
        name: 'Corredera',
        kind: 'slide',
        price: 10,
        lengthM: 0.5,
        sideClearanceM: 0.0125,
      }),
    ).rejects.toThrow(new BadRequestException('A slide needs lengthM, family and sideClearanceM'));
    expect(hardwareRepository.create).not.toHaveBeenCalled();
  });

  it('create acepta una corredera completa y herrajes que no son correderas sin esos campos', async () => {
    const { service } = setup({});
    await expect(
      service.create({
        name: 'Corredera',
        kind: 'slide',
        price: 10,
        lengthM: 0.5,
        family: 'telescopica-45',
        sideClearanceM: 0.0125,
      }),
    ).resolves.toBeDefined();
    await expect(
      service.create({ name: 'Manija', kind: 'handle', price: 10 }),
    ).resolves.toBeDefined();
  });

  it('update valida contra la fila guardada: limpiar la familia de una corredera da 400', async () => {
    const { service, hardwareRepository } = setup({});
    // The DTO types do not admit null, but the PATCH body can carry it at runtime.
    const patch = { family: null } as unknown as { family: string };
    await expect(service.update(ID, patch)).rejects.toBeInstanceOf(BadRequestException);
    expect(hardwareRepository.update).not.toHaveBeenCalled();
  });

  it('update permite un cambio parcial que deja completa la corredera', async () => {
    const { service } = setup({});
    await expect(service.update(ID, { price: 99 })).resolves.toBeDefined();
  });

  it('update responde 400 al pasar una manija a corredera sin sus campos', async () => {
    const { service } = setup({ stored: { id: ID, kind: 'handle' } });
    await expect(service.update(ID, { kind: 'slide' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('HardwareService campos de corredera en otros herrajes', () => {
  const HANDLE = {
    id: ID,
    kind: 'handle',
    family: null,
    lengthM: null,
    sideClearanceM: null,
  };
  const slideFields = [{ lengthM: 0.5 }, { family: 'telescopica-45' }, { sideClearanceM: 0 }];

  it('create responde 400 si no es corredera y trae alguno de sus campos', async () => {
    const { service, hardwareRepository } = setup({});
    for (const field of slideFields) {
      await expect(
        service.create({ name: 'Manija', kind: 'handle', price: 10, ...field }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(hardwareRepository.create).not.toHaveBeenCalled();
  });

  it('update responde 400 al agregar un campo de corredera a una manija', async () => {
    const { service, hardwareRepository } = setup({ stored: HANDLE });
    for (const field of slideFields) {
      await expect(service.update(ID, field)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(hardwareRepository.update).not.toHaveBeenCalled();
  });

  it('update responde 400 al pasar una corredera a manija sin limpiar sus campos', async () => {
    const { service, hardwareRepository } = setup({});
    await expect(service.update(ID, { kind: 'handle' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(hardwareRepository.update).not.toHaveBeenCalled();
  });

  it('update permite pasar una corredera a manija limpiando sus campos con null', async () => {
    const { service } = setup({});
    // The DTO types do not admit null, but the PATCH body can carry it at runtime.
    const patch = {
      kind: 'handle',
      lengthM: null,
      family: null,
      sideClearanceM: null,
    } as unknown as { kind: string };
    await expect(service.update(ID, patch)).resolves.toBeDefined();
  });
});

describe('HardwareService medidas de perforación', () => {
  const HINGE = {
    id: ID,
    kind: 'hinge',
    family: null,
    lengthM: null,
    sideClearanceM: null,
    drilling: null,
  };
  const HANDLE = { ...HINGE, kind: 'handle' };
  const slide = (drilling: unknown) => ({ ...SLIDE, drilling });
  const newSlide = {
    name: 'Corredera',
    kind: 'slide',
    price: 10,
    lengthM: 0.5,
    family: 'telescopica-45',
    sideClearanceM: 0.0125,
  };

  it('create responde 400 con drilling en una manija o con campos del otro tipo', async () => {
    const { service, hardwareRepository } = setup({});
    const cases = [
      { name: 'Manija', kind: 'handle', price: 10, drilling: {} },
      { name: 'Bisagra', kind: 'hinge', price: 10, drilling: { axisHeightM: 0.03 } },
      { name: 'Bisagra', kind: 'hinge', price: 10, drilling: { holesFromFrontM: null } },
      { ...newSlide, drilling: { cupDepthM: 0.012 } },
    ];
    for (const dto of cases) {
      await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(hardwareRepository.create).not.toHaveBeenCalled();
  });

  it('create guarda las medidas y acepta null en cualquier tipo', async () => {
    const { service, hardwareRepository } = setup({});
    const drilling = { holesFromFrontM: [0.037, 0.261] };
    await service.create({ ...newSlide, drilling });
    expect(hardwareRepository.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ drilling }),
    );
    await service.create({ name: 'Manija', kind: 'handle', price: 10, drilling: null });
    expect(hardwareRepository.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ drilling: null }),
    );
  });

  it('update valida drilling contra el tipo de la fila guardada', async () => {
    const cases = [
      { stored: HANDLE, drilling: {} },
      { stored: HINGE, drilling: { holeDepthM: 0.012 } },
      { stored: slide(null), drilling: { plateSetbackM: 0.045 } },
    ];
    for (const { stored, drilling } of cases) {
      const { service, hardwareRepository } = setup({ stored });
      await expect(service.update(ID, { drilling })).rejects.toBeInstanceOf(BadRequestException);
      expect(hardwareRepository.update).not.toHaveBeenCalled();
    }
  });

  it('responde 400 si holesFromFrontM no es creciente o llega al largo de la corredera', async () => {
    for (const holesFromFrontM of [[0.261, 0.037], [0.037, 0.037], [0.037, 0.5], [0.6]]) {
      const { service, hardwareRepository } = setup({ stored: slide(null) });
      await expect(service.update(ID, { drilling: { holesFromFrontM } })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        service.create({ ...newSlide, drilling: { holesFromFrontM } }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(hardwareRepository.update).not.toHaveBeenCalled();
      expect(hardwareRepository.create).not.toHaveBeenCalled();
    }
  });

  it('update valida el drilling guardado al acortar la corredera o cambiar el tipo', async () => {
    const stored = slide({ holesFromFrontM: [0.037, 0.453] });
    const { service, hardwareRepository } = setup({ stored });
    await expect(service.update(ID, { lengthM: 0.45 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const toHinge = {
      kind: 'hinge',
      lengthM: null,
      family: null,
      sideClearanceM: null,
    } as unknown as { kind: string };
    await expect(service.update(ID, toHinge)).rejects.toBeInstanceOf(BadRequestException);
    expect(hardwareRepository.update).not.toHaveBeenCalled();
    await expect(service.update(ID, { ...toHinge, drilling: null })).resolves.toBeDefined();
  });

  it('update con drilling null vuelve a los valores por defecto', async () => {
    const { service, hardwareRepository } = setup({ stored: slide({ axisHeightM: 0.03 }) });
    await service.update(ID, { drilling: null });
    expect(hardwareRepository.update).toHaveBeenCalledWith(ID, { drilling: null });
  });
});

describe('HardwareService proveedor', () => {
  const missing = new BadRequestException(`Supplier with id ${SUPPLIER_ID} not found`);

  it('responde 400 en el alta y en el cambio si el proveedor no existe', async () => {
    const { service, hardwareRepository, supplierRepository } = setup({});
    supplierRepository.findById.mockResolvedValue(null);
    await expect(
      service.create({ name: 'Manija', kind: 'handle', price: 10, supplierId: SUPPLIER_ID }),
    ).rejects.toThrow(missing);
    await expect(service.update(ID, { supplierId: SUPPLIER_ID })).rejects.toThrow(missing);
    expect(hardwareRepository.create).not.toHaveBeenCalled();
    expect(hardwareRepository.update).not.toHaveBeenCalled();
  });

  it('guarda los campos nuevos en el alta y en el cambio', async () => {
    const { service, hardwareRepository, supplierRepository } = setup({});
    const fields = { supplierId: SUPPLIER_ID, supplierCode: 'MAN-1', packQty: 20 };
    await service.create({ name: 'Manija', kind: 'handle', price: 10, ...fields });
    await service.update(ID, fields);
    expect(supplierRepository.findById).toHaveBeenCalledWith(SUPPLIER_ID);
    expect(hardwareRepository.create).toHaveBeenCalledWith(expect.objectContaining(fields));
    expect(hardwareRepository.update).toHaveBeenCalledWith(ID, expect.objectContaining(fields));
  });

  it('deja borrar el proveedor con null sin buscarlo', async () => {
    const { service, hardwareRepository, supplierRepository } = setup({});
    await service.update(ID, { supplierId: null });
    expect(supplierRepository.findById).not.toHaveBeenCalled();
    expect(hardwareRepository.update).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ supplierId: null }),
    );
  });
});

describe('HardwareService stock', () => {
  it('guarda stockQty en el alta y en el cambio', async () => {
    const { service, hardwareRepository } = setup({
      stored: { id: ID, kind: 'handle', lengthM: null, family: null, sideClearanceM: null },
    });
    await service.create({ name: 'Manija', kind: 'handle', price: 1, stockQty: 5 });
    await service.update(ID, { stockQty: 0 });
    expect(hardwareRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ stockQty: 5 }),
    );
    expect(hardwareRepository.update).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ stockQty: 0 }),
    );
  });
});
