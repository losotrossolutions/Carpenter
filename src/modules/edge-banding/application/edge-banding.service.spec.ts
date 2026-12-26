import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { SupplierRepository } from '../../supplier/domain/supplier.repository';
import { EdgeBandingRepository } from '../domain/edge-banding.repository';
import { EdgeBandingService } from './edge-banding.service';

const SUPPLIER_ID = '66666666-6666-4666-8666-666666666666';
const EDGE_ID = '44444444-4444-4444-8444-444444444444';

function duplicatedCode() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

function setup(options: { exists?: boolean; references?: number; writeError?: Error }) {
  const writeResult = options.writeError
    ? jest.fn().mockRejectedValue(options.writeError)
    : jest.fn().mockResolvedValue({ id: EDGE_ID });
  const edgeBandingRepository = {
    findById: jest.fn().mockResolvedValue(options.exists === false ? null : { id: EDGE_ID }),
    create: writeResult,
    update: writeResult,
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const furnitureRepository = {
    countReferencingEdgeBanding: jest.fn().mockResolvedValue(options.references ?? 0),
    findReferencingEdgeBanding: jest.fn().mockResolvedValue(USED_BY),
  };
  const supplierRepository = {
    findById: jest.fn().mockResolvedValue({ id: SUPPLIER_ID }),
  };
  const service = new EdgeBandingService(
    edgeBandingRepository as unknown as EdgeBandingRepository,
    furnitureRepository as unknown as FurnitureRepository,
    supplierRepository as unknown as SupplierRepository,
  );
  return { service, edgeBandingRepository, furnitureRepository, supplierRepository };
}

const USED_BY = ['f1', 'f2'].map((furnitureId) => ({
  projectId: 'p1',
  projectName: 'Cocina',
  furnitureId,
  furnitureName: `Mueble ${furnitureId}`,
}));

describe('EdgeBandingService.remove', () => {
  it('responde 409 y no borra si hay muebles que usan el tapacanto', async () => {
    const { service, edgeBandingRepository } = setup({ references: 3 });
    await expect(service.remove(EDGE_ID)).rejects.toThrow(
      new ConflictException(`EdgeBanding with id ${EDGE_ID} is used by 3 furniture item(s)`),
    );
    expect(edgeBandingRepository.delete).not.toHaveBeenCalled();
  });

  it('el 409 informa el total y los muebles que usan el tapacanto', async () => {
    const { service, furnitureRepository } = setup({ references: 2 });
    const error = await service.remove(EDGE_ID).catch((e: ConflictException) => e);
    expect((error as ConflictException).getResponse()).toEqual({
      message: `EdgeBanding with id ${EDGE_ID} is used by 2 furniture item(s)`,
      total: 2,
      usedBy: USED_BY,
    });
    expect(furnitureRepository.findReferencingEdgeBanding).toHaveBeenCalledWith(EDGE_ID);
  });

  it('borra el tapacanto si ningún mueble lo usa', async () => {
    const { service, edgeBandingRepository } = setup({ references: 0 });
    await service.remove(EDGE_ID);
    expect(edgeBandingRepository.delete).toHaveBeenCalledWith(EDGE_ID);
  });

  it('responde 404 si el tapacanto no existe', async () => {
    const { service, edgeBandingRepository } = setup({ exists: false });
    await expect(service.remove(EDGE_ID)).rejects.toBeInstanceOf(NotFoundException);
    expect(edgeBandingRepository.delete).not.toHaveBeenCalled();
  });
});

describe('EdgeBandingService.findOne', () => {
  it('responde 404 si el tapacanto no existe', async () => {
    const { service } = setup({ exists: false });
    await expect(service.findOne(EDGE_ID)).rejects.toThrow(
      new NotFoundException(`EdgeBanding with id ${EDGE_ID} not found`),
    );
  });
});

describe('EdgeBandingService código duplicado', () => {
  it('create responde 409 si el código ya existe', async () => {
    const { service } = setup({ writeError: duplicatedCode() });
    await expect(
      service.create({ name: 'PVC', thickness: 0.002, pricePerMeter: 10, code: 'pvc-x' }),
    ).rejects.toThrow(new ConflictException('EdgeBanding with code pvc-x already exists'));
  });

  it('update responde 409 si el código ya existe', async () => {
    const { service } = setup({ writeError: duplicatedCode() });
    await expect(service.update(EDGE_ID, { code: 'pvc-x' })).rejects.toThrow(
      new ConflictException('EdgeBanding with code pvc-x already exists'),
    );
  });

  it('update responde 404 si el tapacanto no existe', async () => {
    const { service } = setup({ exists: false });
    await expect(service.update(EDGE_ID, { name: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('EdgeBandingService proveedor', () => {
  const missing = new BadRequestException(`Supplier with id ${SUPPLIER_ID} not found`);

  it('responde 400 en el alta y en el cambio si el proveedor no existe', async () => {
    const { service, edgeBandingRepository, supplierRepository } = setup({});
    supplierRepository.findById.mockResolvedValue(null);
    await expect(
      service.create({ name: 'PVC', thickness: 0.002, pricePerMeter: 10, supplierId: SUPPLIER_ID }),
    ).rejects.toThrow(missing);
    await expect(service.update(EDGE_ID, { supplierId: SUPPLIER_ID })).rejects.toThrow(missing);
    expect(edgeBandingRepository.create).not.toHaveBeenCalled();
    expect(edgeBandingRepository.update).not.toHaveBeenCalled();
  });

  it('guarda los campos nuevos en el alta y en el cambio', async () => {
    const { service, edgeBandingRepository, supplierRepository } = setup({});
    const fields = { supplierId: SUPPLIER_ID, supplierCode: 'PVC-22', rollLengthM: 50 };
    await service.create({ name: 'PVC', thickness: 0.002, pricePerMeter: 10, ...fields });
    await service.update(EDGE_ID, fields);
    expect(supplierRepository.findById).toHaveBeenCalledWith(SUPPLIER_ID);
    expect(edgeBandingRepository.create).toHaveBeenCalledWith(expect.objectContaining(fields));
    expect(edgeBandingRepository.update).toHaveBeenCalledWith(EDGE_ID, expect.objectContaining(fields));
  });

  it('deja borrar el proveedor con null sin buscarlo', async () => {
    const { service, edgeBandingRepository, supplierRepository } = setup({});
    await service.update(EDGE_ID, { supplierId: null });
    expect(supplierRepository.findById).not.toHaveBeenCalled();
    expect(edgeBandingRepository.update).toHaveBeenCalledWith(
      EDGE_ID,
      expect.objectContaining({ supplierId: null }),
    );
  });
});

describe('EdgeBandingService stock', () => {
  it('guarda stockMeters en el alta y en el cambio', async () => {
    const { service, edgeBandingRepository } = setup({});
    await service.create({ name: 'PVC', thickness: 0.002, pricePerMeter: 1, stockMeters: 40 });
    await service.update(EDGE_ID, { stockMeters: 7.36 });
    expect(edgeBandingRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ stockMeters: 40 }),
    );
    expect(edgeBandingRepository.update).toHaveBeenCalledWith(
      EDGE_ID,
      expect.objectContaining({ stockMeters: 7.36 }),
    );
  });
});
