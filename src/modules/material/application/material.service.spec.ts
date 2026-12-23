import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { MaterialRepository } from '../domain/material.repository';
import { MaterialService } from './material.service';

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
    update: jest.fn(),
  };
  const furnitureRepository = {
    countReferencingMaterial: jest.fn().mockResolvedValue(options.references ?? 0),
    findReferencingMaterial: jest.fn().mockResolvedValue(USED_BY),
  };
  const service = new MaterialService(
    materialRepository as unknown as MaterialRepository,
    furnitureRepository as unknown as FurnitureRepository,
  );
  return { service, materialRepository, furnitureRepository };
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
