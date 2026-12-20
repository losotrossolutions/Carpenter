import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { FurnitureRepository } from '../domain/furniture.repository';
import { CreateFurnitureDto } from '../dto/create-furniture.dto';
import { FurnitureService } from './furniture.service';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const FURNITURE_ID = '22222222-2222-4222-8222-222222222222';
const MATERIAL_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_MATERIAL_ID = '44444444-4444-4444-8444-444444444444';

function buildDto(): CreateFurnitureDto {
  return {
    id: FURNITURE_ID,
    projectId: PROJECT_ID,
    type: 'base_cabinet',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.7 }] }],
    materialConfig: {
      defaultMaterialId: MATERIAL_ID,
      overrides: { panels: { 'panel-left': OTHER_MATERIAL_ID }, shelves: {}, compartments: {} },
    },
  } as CreateFurnitureDto;
}

function existingRow(over: Record<string, unknown> = {}) {
  return {
    id: FURNITURE_ID,
    projectId: PROJECT_ID,
    type: 'base_cabinet',
    name: null,
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.764 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.764 }] },
    ],
    materialConfig: {
      defaultMaterialId: MATERIAL_ID,
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
    ...over,
  };
}

function sumWidths(compartments: unknown): number {
  return (compartments as { width: number }[]).reduce((s, c) => s + c.width, 0);
}

function setup(options: { project?: boolean; existing?: boolean; materials?: string[] }) {
  const repository = {
    create: jest.fn().mockImplementation((data) => Promise.resolve(data)),
    findAllByProject: jest.fn().mockResolvedValue([]),
    findById: jest.fn().mockResolvedValue(options.existing ? existingRow() : null),
    update: jest.fn().mockImplementation((_id, data) => Promise.resolve(data)),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const prisma = {
    project: {
      findUnique: jest.fn().mockResolvedValue(options.project === false ? null : { id: PROJECT_ID }),
    },
    material: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          (options.materials ?? [MATERIAL_ID, OTHER_MATERIAL_ID]).map((id) => ({
            id,
            name: `Mat ${id}`,
            thickness: 0.018,
            price: '24000',
          })),
        ),
    },
  };
  const service = new FurnitureService(
    repository as unknown as FurnitureRepository,
    prisma as unknown as PrismaService,
  );
  return { service, repository, prisma };
}

describe('FurnitureService', () => {
  it('crea el mueble con el id del cliente', async () => {
    const { service, repository } = setup({});
    await service.create(buildDto());
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ id: FURNITURE_ID, projectId: PROJECT_ID }),
    );
  });

  it('responde 404 si el proyecto no existe', async () => {
    const { service } = setup({ project: false });
    await expect(service.create(buildDto())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('responde 409 si el id ya existe', async () => {
    const { service } = setup({ existing: true });
    await expect(service.create(buildDto())).rejects.toBeInstanceOf(ConflictException);
  });

  it('responde 400 si el material por defecto no existe', async () => {
    const { service } = setup({ materials: [OTHER_MATERIAL_ID] });
    await expect(service.create(buildDto())).rejects.toThrow(
      new BadRequestException(`Material with id ${MATERIAL_ID} not found`),
    );
  });

  it('responde 400 si un override apunta a un material inexistente', async () => {
    const { service } = setup({ materials: [MATERIAL_ID] });
    await expect(service.create(buildDto())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('responde 404 al actualizar un mueble inexistente', async () => {
    const { service } = setup({});
    await expect(service.update(FURNITURE_ID, { width: 1 })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('responde 400 al actualizar con un material de override inválido', async () => {
    const { service } = setup({ existing: true, materials: [MATERIAL_ID] });
    await expect(
      service.update(FURNITURE_ID, { materialConfig: buildDto().materialConfig }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('actualiza parcialmente un mueble existente', async () => {
    const { service, repository } = setup({ existing: true });
    await service.update(FURNITURE_ID, { width: 1 });
    expect(repository.update).toHaveBeenCalledWith(
      FURNITURE_ID,
      expect.objectContaining({ width: 1 }),
    );
  });

  it('responde 404 al eliminar o leer un mueble inexistente', async () => {
    const { service } = setup({});
    await expect(service.remove(FURNITURE_ID)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.findOne(FURNITURE_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('elimina un mueble existente', async () => {
    const { service, repository } = setup({ existing: true });
    await service.remove(FURNITURE_ID);
    expect(repository.delete).toHaveBeenCalledWith(FURNITURE_ID);
  });

  it('lista por proyecto', async () => {
    const { service, repository } = setup({});
    await service.findAllByProject(PROJECT_ID);
    expect(repository.findAllByProject).toHaveBeenCalledWith(PROJECT_ID);
  });
  it('create normaliza vanos que no suman el ancho', async () => {
    const { service, repository } = setup({});
    const dto = buildDto();
    dto.width = 0.8;
    await service.create(dto);
    const saved = repository.create.mock.calls[0][0];
    expect(saved.width).toBe(0.8);
    expect(sumWidths(saved.compartments)).toBeCloseTo(0.8, 6);
  });

  it('update con vanos incoherentes guarda la suma igual al ancho', async () => {
    const { service, repository } = setup({ existing: true });
    await service.update(FURNITURE_ID, {
      compartments: [
        { id: 'c1', width: 0.1, sections: [{ id: 's1', height: 0.764 }] },
        { id: 'c2', width: 0.1, sections: [{ id: 's2', height: 0.764 }] },
      ],
    });
    const data = repository.update.mock.calls[0][1];
    expect(sumWidths(data.compartments)).toBeCloseTo(0.6, 6);
  });

  it('update solo de width reescala los vanos existentes', async () => {
    const { service, repository } = setup({ existing: true });
    await service.update(FURNITURE_ID, { width: 1 });
    const data = repository.update.mock.calls[0][1];
    expect(data.width).toBe(1);
    expect(sumWidths(data.compartments)).toBeCloseTo(1, 6);
  });

  it('update solo de posX no envía los demás campos opcionales', async () => {
    const { service, repository } = setup({ existing: true });
    await service.update(FURNITURE_ID, { posX: 2 });
    const data = repository.update.mock.calls[0][1];
    expect(data.posX).toBe(2);
    expect(data.hasBackPanel).toBeUndefined();
    expect(data.frameColor).toBeUndefined();
    expect(data.type).toBeUndefined();
    expect(data.name).toBeUndefined();
    expect(data.posZ).toBeUndefined();
  });

  it('getCutList devuelve las piezas del mueble', async () => {
    const { service } = setup({ existing: true });
    const pieces = await service.getCutList(FURNITURE_ID);
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.every((p) => p.moduleId === FURNITURE_ID)).toBe(true);
    expect(pieces.map((p) => p.panelId)).toContain('panel-left');
  });

  it('getCutList responde 404 si el mueble no existe', async () => {
    const { service } = setup({});
    await expect(service.getCutList(FURNITURE_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});
