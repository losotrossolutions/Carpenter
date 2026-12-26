import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { SupplierRepository } from '../../supplier/domain/supplier.repository';
import { MaterialRepository } from '../domain/material.repository';
import { MaterialService } from './material.service';

const SUPPLIER_ID = '66666666-6666-4666-8666-666666666666';
const MATERIAL_ID = '33333333-3333-4333-8333-333333333333';

const USED_BY = ['f1', 'f2'].map((furnitureId) => ({
  projectId: 'p1',
  projectName: 'Cocina',
  furnitureId,
  furnitureName: `Mueble ${furnitureId}`,
}));

function setup(options: { exists?: boolean; references?: number }) {
  const materialRepository = {
    findById: jest.fn().mockResolvedValue(options.exists === false ? null : { id: MATERIAL_ID }),
    delete: jest.fn().mockResolvedValue(undefined),
    create: jest.fn(),
    update: jest.fn(),
  };
  const furnitureRepository = {
    countReferencingMaterial: jest.fn().mockResolvedValue(options.references ?? 0),
    findReferencingMaterial: jest.fn().mockResolvedValue(USED_BY),
  };
  const supplierRepository = {
    findById: jest.fn().mockResolvedValue({ id: SUPPLIER_ID }),
  };
  const service = new MaterialService(
    materialRepository as unknown as MaterialRepository,
    furnitureRepository as unknown as FurnitureRepository,
    supplierRepository as unknown as SupplierRepository,
  );
  return { service, materialRepository, furnitureRepository, supplierRepository };
}

describe('MaterialService.update', () => {
  it('responde 409 si el código ya es de otro material', async () => {
    const { service, materialRepository } = setup({});
    materialRepository.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicado', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.update(MATERIAL_ID, { code: 'mel-x' })).rejects.toThrow(
      new ConflictException('Material with code mel-x already exists'),
    );
  });
});

describe('MaterialService.remove', () => {
  it('responde 409 y no borra si hay muebles que usan el material', async () => {
    const { service, materialRepository } = setup({ references: 2 });
    await expect(service.remove(MATERIAL_ID)).rejects.toThrow(
      new ConflictException(`Material with id ${MATERIAL_ID} is used by 2 furniture item(s)`),
    );
    expect(materialRepository.delete).not.toHaveBeenCalled();
  });

  it('el 409 informa el total y los muebles que usan el material', async () => {
    const { service, furnitureRepository } = setup({ references: 2 });
    const error = await service.remove(MATERIAL_ID).catch((e: ConflictException) => e);
    expect((error as ConflictException).getResponse()).toEqual({
      message: `Material with id ${MATERIAL_ID} is used by 2 furniture item(s)`,
      total: 2,
      usedBy: USED_BY,
    });
    expect(furnitureRepository.findReferencingMaterial).toHaveBeenCalledWith(MATERIAL_ID);
  });

  it('borra el material si ningún mueble lo usa', async () => {
    const { service, materialRepository } = setup({ references: 0 });
    await service.remove(MATERIAL_ID);
    expect(materialRepository.delete).toHaveBeenCalledWith(MATERIAL_ID);
  });

  it('responde 404 si el material no existe', async () => {
    const { service, materialRepository } = setup({ exists: false });
    await expect(service.remove(MATERIAL_ID)).rejects.toBeInstanceOf(NotFoundException);
    expect(materialRepository.delete).not.toHaveBeenCalled();
  });
});

describe('MaterialService proveedor', () => {
  const missing = new BadRequestException(`Supplier with id ${SUPPLIER_ID} not found`);

  it('responde 400 en el alta y en el cambio si el proveedor no existe', async () => {
    const { service, materialRepository, supplierRepository } = setup({});
    supplierRepository.findById.mockResolvedValue(null);
    await expect(
      service.create({ name: 'Roble', price: 100, supplierId: SUPPLIER_ID }),
    ).rejects.toThrow(missing);
    await expect(service.update(MATERIAL_ID, { supplierId: SUPPLIER_ID })).rejects.toThrow(missing);
    expect(materialRepository.create).not.toHaveBeenCalled();
    expect(materialRepository.update).not.toHaveBeenCalled();
  });

  it('guarda los campos nuevos en el alta y en el cambio', async () => {
    const { service, materialRepository, supplierRepository } = setup({});
    const fields = { supplierId: SUPPLIER_ID, supplierCode: 'MEL-18' };
    await service.create({ name: 'Roble', price: 100, ...fields });
    await service.update(MATERIAL_ID, fields);
    expect(supplierRepository.findById).toHaveBeenCalledWith(SUPPLIER_ID);
    expect(materialRepository.create).toHaveBeenCalledWith(expect.objectContaining(fields));
    expect(materialRepository.update).toHaveBeenCalledWith(MATERIAL_ID, expect.objectContaining(fields));
  });

  it('deja borrar el proveedor con null sin buscarlo', async () => {
    const { service, materialRepository, supplierRepository } = setup({});
    await service.update(MATERIAL_ID, { supplierId: null });
    expect(supplierRepository.findById).not.toHaveBeenCalled();
    expect(materialRepository.update).toHaveBeenCalledWith(
      MATERIAL_ID,
      expect.objectContaining({ supplierId: null }),
    );
  });
});

describe('MaterialService stock', () => {
  it('guarda stockSheets en el alta y en el cambio', async () => {
    const { service, materialRepository } = setup({});
    await service.create({ name: 'Roble', price: 100, stockSheets: 3 });
    await service.update(MATERIAL_ID, { stockSheets: 0 });
    expect(materialRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ stockSheets: 3 }),
    );
    expect(materialRepository.update).toHaveBeenCalledWith(
      MATERIAL_ID,
      expect.objectContaining({ stockSheets: 0 }),
    );
  });
});
