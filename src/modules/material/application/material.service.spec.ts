import { ConflictException, NotFoundException } from '@nestjs/common';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { MaterialRepository } from '../domain/material.repository';
import { MaterialService } from './material.service';

const MATERIAL_ID = '33333333-3333-4333-8333-333333333333';

function setup(options: { exists?: boolean; references?: number }) {
  const materialRepository = {
    findById: jest.fn().mockResolvedValue(options.exists === false ? null : { id: MATERIAL_ID }),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const furnitureRepository = {
    countReferencingMaterial: jest.fn().mockResolvedValue(options.references ?? 0),
  };
  const service = new MaterialService(
    materialRepository as unknown as MaterialRepository,
    furnitureRepository as unknown as FurnitureRepository,
  );
  return { service, materialRepository, furnitureRepository };
}

describe('MaterialService.remove', () => {
  it('responde 409 y no borra si hay muebles que usan el material', async () => {
    const { service, materialRepository } = setup({ references: 2 });
    await expect(service.remove(MATERIAL_ID)).rejects.toThrow(
      new ConflictException(`Material with id ${MATERIAL_ID} is used by 2 furniture item(s)`),
    );
    expect(materialRepository.delete).not.toHaveBeenCalled();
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
