import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DEFAULT_CONSTRUCTION } from '@core/types';
import { unzipSync } from 'fflate';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BusinessProfileService } from '../../business-profile/application/business-profile.service';
import { FurnitureRepository } from '../domain/furniture.repository';
import { CreateFurnitureDto } from '../dto/create-furniture.dto';
import { FurnitureService } from './furniture.service';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const FURNITURE_ID = '22222222-2222-4222-8222-222222222222';
const MATERIAL_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_MATERIAL_ID = '44444444-4444-4444-8444-444444444444';
const EDGE_ID = '55555555-5555-4555-8555-555555555555';
const OTHER_EDGE_ID = '66666666-6666-4666-8666-666666666666';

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

function setup(options: {
  project?: boolean;
  existing?: boolean;
  materials?: string[];
  edges?: string[];
  hardware?: Record<string, unknown>[];
}) {
  const repository = {
    create: jest.fn().mockImplementation((data) => Promise.resolve(data)),
    findAllByProject: jest.fn().mockResolvedValue([]),
    findById: jest.fn().mockResolvedValue(options.existing ? existingRow() : null),
    update: jest.fn().mockImplementation((_id, data) => Promise.resolve(data)),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const prisma = {
    project: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          options.project === false
            ? null
            : { id: PROJECT_ID, name: 'Cocina', sawKerfM: 0.004, boardTrimM: 0.01 },
        ),
    },
    supplier: { findMany: jest.fn().mockResolvedValue([]) },
    hardware: { findMany: jest.fn().mockResolvedValue(options.hardware ?? []) },
    edgeBanding: {
      findMany: jest.fn().mockResolvedValue(
        (options.edges ?? [EDGE_ID, OTHER_EDGE_ID]).map((id) => ({
          id,
          name: `Canto ${id}`,
          thickness: 0.001,
          discount: true,
          pricePerMeter: '500',
        })),
      ),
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
            boardWidth: 2.75,
            boardHeight: 1.83,
            hasGrain: false,
          })),
        ),
    },
  };
  const businessProfile = { get: jest.fn().mockResolvedValue({ name: 'Carpintería Ejemplo' }) };
  const service = new FurnitureService(
    repository as unknown as FurnitureRepository,
    prisma as unknown as PrismaService,
    businessProfile as unknown as BusinessProfileService,
  );
  return { service, repository, prisma };
}

describe('FurnitureService', () => {
  it('el pedido responde 404 si el proyecto no existe', async () => {
    const { service } = setup({ project: false });
    await expect(service.getPurchaseOrder(PROJECT_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('el pedido de un proyecto sin muebles no tiene grupos', async () => {
    const { service } = setup({});
    expect(await service.getPurchaseOrder(PROJECT_ID)).toEqual({
      projectName: 'Cocina',
      businessName: 'Carpintería Ejemplo',
      groups: [],
      total: '0.00',
      furnitureCount: 0,
    });
  });

  it('el pedido pide los proveedores por nombre y agrupa lo que tiene proveedor', async () => {
    const { service, repository, prisma } = setup({});
    repository.findAllByProject.mockResolvedValue([existingRow()]);
    const [material] = await prisma.material.findMany();
    prisma.material.findMany.mockResolvedValue([{ ...material, supplierId: 'sur' }]);
    prisma.supplier.findMany.mockResolvedValue([
      { id: 'sur', name: 'Maderera Sur', phone: null, email: null },
    ]);
    const doc = await service.getPurchaseOrder(PROJECT_ID);
    expect(prisma.supplier.findMany).toHaveBeenCalledWith({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    expect(doc.furnitureCount).toBe(1);
    expect(doc.groups[0].supplier).toMatchObject({ id: 'sur', name: 'Maderera Sur' });
    expect(doc.groups[0].lines[0]).toMatchObject({ kind: 'board', itemId: MATERIAL_ID });
  });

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
    // hasBackPanel y construction se guardan siempre juntos, derivados de la construcción
    expect(data.hasBackPanel).toBe(true);
    expect(data.construction).toEqual({
      ...DEFAULT_CONSTRUCTION,
      back: { ...DEFAULT_CONSTRUCTION.back, materialId: MATERIAL_ID },
    });
    expect(data.frameColor).toBeUndefined();
    expect(data.type).toBeUndefined();
    expect(data.name).toBeUndefined();
    expect(data.posZ).toBeUndefined();
  });

  describe('construcción', () => {
    const grooved = {
      back: {
        type: 'grooved' as const,
        thickness: 0.006,
        materialId: OTHER_MATERIAL_ID,
        grooveDepth: 0.01,
        grooveOffset: 0.02,
      },
      shelves: { frontSetback: 0.03, widthClearance: 0.002 },
      fronts: { gap: 0.004 },
      drawers: { heightReduction: 0.06 },
    };

    it('create sin construction guarda la de por defecto y hasBackPanel true', async () => {
      const { service, repository } = setup({});
      await service.create(buildDto());
      const saved = repository.create.mock.calls[0][0];
      expect(saved.construction).toEqual({
        ...DEFAULT_CONSTRUCTION,
        back: { ...DEFAULT_CONSTRUCTION.back, materialId: MATERIAL_ID },
      });
      expect(saved.hasBackPanel).toBe(true);
    });

    it('create con hasBackPanel false guarda la trasera type none', async () => {
      const { service, repository } = setup({});
      await service.create({ ...buildDto(), hasBackPanel: false });
      const saved = repository.create.mock.calls[0][0];
      expect(saved.construction.back.type).toBe('none');
      expect(saved.hasBackPanel).toBe(false);
    });

    it('create: la construcción gana si contradice hasBackPanel', async () => {
      const { service, repository } = setup({});
      await service.create({ ...buildDto(), hasBackPanel: false, construction: grooved });
      const saved = repository.create.mock.calls[0][0];
      expect(saved.construction.back.type).toBe('grooved');
      expect(saved.hasBackPanel).toBe(true);
    });

    it('create guarda un objeto plano', async () => {
      const { service, repository } = setup({});
      await service.create({ ...buildDto(), construction: grooved });
      const saved = repository.create.mock.calls[0][0];
      expect(Object.getPrototypeOf(saved.construction)).toBe(Object.prototype);
      expect(saved.construction).toEqual(grooved);
    });

    it('responde 400 si el material de la trasera no existe (create y update)', async () => {
      const { service } = setup({ materials: [MATERIAL_ID] });
      await expect(service.create({ ...buildDto(), construction: grooved })).rejects.toThrow(
        new BadRequestException(`Material with id ${OTHER_MATERIAL_ID} not found`),
      );
      const other = setup({ existing: true, materials: [MATERIAL_ID] });
      await expect(
        other.service.update(FURNITURE_ID, { construction: grooved }),
      ).rejects.toThrow(new BadRequestException(`Material with id ${OTHER_MATERIAL_ID} not found`));
    });

    it('update solo de hasBackPanel false pasa la trasera a none', async () => {
      const { service, repository } = setup({ existing: true });
      await service.update(FURNITURE_ID, { hasBackPanel: false });
      const data = repository.update.mock.calls[0][1];
      expect(data.construction.back.type).toBe('none');
      expect(data.hasBackPanel).toBe(false);
    });

    it('update solo de hasBackPanel true restaura la trasera clavada', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(
        existingRow({
          hasBackPanel: false,
          construction: { ...DEFAULT_CONSTRUCTION, back: { ...DEFAULT_CONSTRUCTION.back, type: 'none' } },
        }),
      );
      await service.update(FURNITURE_ID, { hasBackPanel: true });
      const data = repository.update.mock.calls[0][1];
      expect(data.construction.back.type).toBe('nailed');
      expect(data.hasBackPanel).toBe(true);
    });

    it('update de posX conserva la construcción guardada, con su materialId', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(existingRow({ construction: grooved }));
      await service.update(FURNITURE_ID, { posX: 2 });
      const data = repository.update.mock.calls[0][1];
      expect(data.construction).toEqual(grooved);
      expect(data.hasBackPanel).toBe(true);
      expect(Object.getPrototypeOf(data.construction)).toBe(Object.prototype);
    });

    it('update con construction la reemplaza', async () => {
      const { service, repository } = setup({ existing: true });
      await service.update(FURNITURE_ID, { construction: grooved });
      expect(repository.update.mock.calls[0][1].construction).toEqual(grooved);
    });

    it('getCutList de un mueble con trasera en ranura incluye notas', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(existingRow({ construction: grooved }));
      const pieces = await service.getCutList(FURNITURE_ID);
      expect(pieces.some((p) => !!p.notes)).toBe(true);
    });
  });

  describe('cantos', () => {
    const edgeConfig = {
      defaultEdgeBandingId: EDGE_ID,
      overrides: { 'panel-left': { L2: OTHER_EDGE_ID, A1: null as string | null } },
    };

    it('responde 400 si el tapacanto por defecto no existe (create y update)', async () => {
      const error = new BadRequestException(`EdgeBanding with id ${EDGE_ID} not found`);
      const { service } = setup({ edges: [OTHER_EDGE_ID] });
      await expect(
        service.create({ ...buildDto(), edgeConfig: { defaultEdgeBandingId: EDGE_ID, overrides: {} } }),
      ).rejects.toThrow(error);
      const other = setup({ existing: true, edges: [OTHER_EDGE_ID] });
      await expect(
        other.service.update(FURNITURE_ID, { edgeConfig }),
      ).rejects.toThrow(error);
    });

    it('responde 400 si un override apunta a un tapacanto inexistente', async () => {
      const { service, repository } = setup({ edges: [EDGE_ID] });
      await expect(service.create({ ...buildDto(), edgeConfig })).rejects.toThrow(
        new BadRequestException(`EdgeBanding with id ${OTHER_EDGE_ID} not found`),
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('create sin edgeConfig guarda el de por defecto', async () => {
      const { service, repository } = setup({});
      await service.create(buildDto());
      expect(repository.create.mock.calls[0][0].edgeConfig).toEqual({
        defaultEdgeBandingId: null,
        overrides: {},
      });
    });

    it('create guarda el edgeConfig normalizado y como objeto plano', async () => {
      const { service, repository } = setup({});
      await service.create({
        ...buildDto(),
        edgeConfig: {
          ...edgeConfig,
          overrides: { ...edgeConfig.overrides, 'panel-fantasma': { L1: EDGE_ID } },
        },
      });
      const saved = repository.create.mock.calls[0][0].edgeConfig;
      expect(saved).toEqual(edgeConfig);
      expect(Object.getPrototypeOf(saved)).toBe(Object.prototype);
    });

    it('update con edgeConfig lo reemplaza y descarta los paneles inexistentes', async () => {
      const { service, repository } = setup({ existing: true });
      await service.update(FURNITURE_ID, {
        edgeConfig: {
          ...edgeConfig,
          overrides: { ...edgeConfig.overrides, 'separator-9': { L1: EDGE_ID } },
        },
      });
      expect(repository.update.mock.calls[0][1].edgeConfig).toEqual(edgeConfig);
    });

    it('update de otro campo conserva el edgeConfig guardado', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(existingRow({ edgeConfig }));
      await service.update(FURNITURE_ID, { posX: 2 });
      expect(repository.update.mock.calls[0][1].edgeConfig).toEqual(edgeConfig);
    });

    it('quitar un vano descarta los overrides de los tabiques que ya no existen', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(
        existingRow({
          edgeConfig: {
            defaultEdgeBandingId: EDGE_ID,
            overrides: { 'separator-1': { L1: null }, 'panel-left': { L2: EDGE_ID } },
          },
        }),
      );
      await service.update(FURNITURE_ID, {
        compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.764 }] }],
      });
      expect(repository.update.mock.calls[0][1].edgeConfig).toEqual({
        defaultEdgeBandingId: EDGE_ID,
        overrides: { 'panel-left': { L2: EDGE_ID } },
      });
    });
  });

  describe('frentes', () => {
    const FRONT_MATERIAL_ID = '88888888-8888-4888-8888-888888888888';
    const door = (id: string, height: number, hinge?: 'left' | 'right' | 'double') => ({
      id,
      height,
      kind: 'door' as const,
      ...(hinge ? { hinge } : {}),
    });

    it('create sin fronts guarda {} y schemaVersion 4', async () => {
      const { service, repository } = setup({});
      await service.create(buildDto());
      const saved = repository.create.mock.calls[0][0];
      expect(saved.fronts).toEqual({});
      expect(saved.schemaVersion).toBe(4);
    });

    it('create guarda los frentes normalizados como objeto plano', async () => {
      const { service, repository } = setup({});
      await service.create({
        ...buildDto(),
        fronts: {
          c1: [door('z1', 0.2, 'right'), door('z2', 0.2)],
          fantasma: [door('z3', 0.8, 'left')],
        },
      });
      const saved = repository.create.mock.calls[0][0].fronts;
      expect(Object.keys(saved)).toEqual(['c1']);
      expect(saved.c1.map((z: { height: number }) => z.height)).toEqual([0.4, 0.4]);
      expect(saved.c1.map((z: { hinge: string }) => z.hinge)).toEqual(['right', 'left']);
      expect(Object.getPrototypeOf(saved)).toBe(Object.prototype);
    });

    it('responde 400 si el material de frentes no existe (create y update)', async () => {
      const error = new BadRequestException(`Material with id ${FRONT_MATERIAL_ID} not found`);
      const materialConfig = { ...buildDto().materialConfig, frontsMaterialId: FRONT_MATERIAL_ID };
      const { service, repository } = setup({});
      await expect(service.create({ ...buildDto(), materialConfig })).rejects.toThrow(error);
      expect(repository.create).not.toHaveBeenCalled();
      const other = setup({ existing: true });
      await expect(other.service.update(FURNITURE_ID, { materialConfig })).rejects.toThrow(error);
    });

    it('responde 400 si un override de frente apunta a un material inexistente', async () => {
      const { service } = setup({});
      const base = buildDto().materialConfig;
      const materialConfig = {
        ...base,
        overrides: { ...base.overrides, fronts: { 'front-c1-z0': FRONT_MATERIAL_ID } },
      };
      await expect(service.create({ ...buildDto(), materialConfig })).rejects.toThrow(
        new BadRequestException(`Material with id ${FRONT_MATERIAL_ID} not found`),
      );
    });

    it('guarda el material de frentes y sus overrides cuando existen', async () => {
      const { service, repository } = setup({
        materials: [MATERIAL_ID, OTHER_MATERIAL_ID, FRONT_MATERIAL_ID],
      });
      const base = buildDto().materialConfig;
      await service.create({
        ...buildDto(),
        fronts: { c1: [door('z1', 0.8, 'left')] },
        materialConfig: {
          ...base,
          frontsMaterialId: FRONT_MATERIAL_ID,
          overrides: { ...base.overrides, fronts: { 'front-c1-z0': OTHER_MATERIAL_ID } },
        },
      });
      const saved = repository.create.mock.calls[0][0].materialConfig;
      expect(saved.frontsMaterialId).toBe(FRONT_MATERIAL_ID);
      expect(saved.overrides.fronts).toEqual({ 'front-c1-z0': OTHER_MATERIAL_ID });
    });

    it('update de otro campo conserva los frentes guardados', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(
        existingRow({ fronts: { c1: [door('z1', 0.8, 'left')], c2: [door('z2', 0.8, 'right')] } }),
      );
      await service.update(FURNITURE_ID, { posX: 2 });
      const data = repository.update.mock.calls[0][1];
      expect(data.fronts.c2[0]).toEqual({ id: 'z2', height: 0.8, kind: 'door', hinge: 'right' });
      expect(Object.keys(data.fronts)).toEqual(['c1', 'c2']);
      expect(data.schemaVersion).toBe(4);
    });

    it('update con fronts los reemplaza', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(existingRow({ fronts: { c1: [door('z1', 0.8)] } }));
      await service.update(FURNITURE_ID, { fronts: { c2: [door('z9', 0.8, 'double')] } });
      const data = repository.update.mock.calls[0][1];
      expect(Object.keys(data.fronts)).toEqual(['c2']);
      expect(data.fronts.c2[0].hinge).toBe('double');
    });

    it('cambiar el alto reescala los frentes guardados', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(
        existingRow({
          fronts: { c1: [door('z1', 0.2, 'left'), door('z2', 0.6, 'left')] },
        }),
      );
      await service.update(FURNITURE_ID, { height: 1.6 });
      const data = repository.update.mock.calls[0][1];
      const heights = data.fronts.c1.map((z: { height: number }) => z.height);
      expect(heights[0]).toBeCloseTo(0.4, 9);
      expect(heights[1]).toBeCloseTo(1.2, 9);
    });

    it('quitar un vano descarta sus frentes', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(
        existingRow({ fronts: { c1: [door('z1', 0.8)], c2: [door('z2', 0.8)] } }),
      );
      await service.update(FURNITURE_ID, {
        compartments: [{ id: 'c1', width: 0.6, sections: [{ id: 's1', height: 0.764 }] }],
      });
      expect(Object.keys(repository.update.mock.calls[0][1].fronts)).toEqual(['c1']);
    });

    it('getCutList incluye los frentes del mueble guardado', async () => {
      const { service, repository } = setup({ existing: true });
      repository.findById.mockResolvedValue(
        existingRow({
          fronts: { c1: [door('z1', 0.8, 'left')] },
          hardwareConfig: { hingeId: 'bisagra', slideFamily: null, handleId: null },
        }),
      );
      const pieces = await service.getCutList(FURNITURE_ID);
      const front = pieces.find((p) => p.panelId === 'front-c1-z0');
      expect(front?.role).toBe('door');
      expect(front?.notes?.[0]).toContain('Perforación bisagra');
    });
  });

  describe('herrajes', () => {
    const HINGE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const OTHER_HINGE_ID = 'abababab-abab-4bab-8bab-abababababab';
    const HANDLE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const SLIDE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const hw = (
      id: string,
      kind: string,
      extra: Record<string, unknown> = {},
    ): Record<string, unknown> => ({
      id,
      name: `H ${id}`,
      kind,
      price: '100',
      unit: kind === 'slide' ? 'pair' : 'unit',
      lengthM: null,
      family: null,
      sideClearanceM: null,
      ...extra,
    });
    const hardware = [
      hw(HINGE_ID, 'hinge'),
      hw(OTHER_HINGE_ID, 'hinge'),
      hw(HANDLE_ID, 'handle'),
      hw(SLIDE_ID, 'slide', { lengthM: 0.5, family: 'telescopica 45', sideClearanceM: 0.0125 }),
    ];

    it('create guarda el hardwareConfig elegido y schemaVersion 4', async () => {
      const { service, repository } = setup({ hardware });
      await service.create({
        ...buildDto(),
        hardwareConfig: { hingeId: OTHER_HINGE_ID, slideFamily: null, handleId: HANDLE_ID },
      });
      const saved = repository.create.mock.calls[0][0];
      expect(saved.hardwareConfig).toEqual({
        hingeId: OTHER_HINGE_ID,
        slideFamily: null,
        handleId: HANDLE_ID,
      });
      expect(saved.schemaVersion).toBe(4);
    });

    it('create sin hardwareConfig guarda los herrajes por defecto del catálogo', async () => {
      const { service, repository } = setup({ hardware });
      await service.create(buildDto());
      expect(repository.create.mock.calls[0][0].hardwareConfig).toEqual({
        hingeId: expect.any(String),
        slideFamily: 'telescopica 45',
        handleId: HANDLE_ID,
      });
    });

    it('responde 400 si la bisagra no existe o no es una bisagra (create y update)', async () => {
      const { service, repository } = setup({ hardware });
      const missing = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
      await expect(
        service.create({
          ...buildDto(),
          hardwareConfig: { hingeId: missing },
        }),
      ).rejects.toThrow(new BadRequestException(`Hardware with id ${missing} not found`));
      await expect(
        service.create({ ...buildDto(), hardwareConfig: { hingeId: HANDLE_ID } }),
      ).rejects.toThrow(new BadRequestException(`Hardware with id ${HANDLE_ID} is not a hinge`));
      expect(repository.create).not.toHaveBeenCalled();
      const other = setup({ existing: true, hardware });
      await expect(
        other.service.update(FURNITURE_ID, { hardwareConfig: { hingeId: SLIDE_ID } }),
      ).rejects.toThrow(new BadRequestException(`Hardware with id ${SLIDE_ID} is not a hinge`));
    });

    it('responde 400 si la manija no es una manija', async () => {
      const { service } = setup({ hardware });
      await expect(
        service.create({ ...buildDto(), hardwareConfig: { handleId: HINGE_ID } }),
      ).rejects.toThrow(new BadRequestException(`Hardware with id ${HINGE_ID} is not a handle`));
    });

    it('responde 400 si ninguna corredera tiene la familia', async () => {
      const { service } = setup({ hardware });
      await expect(
        service.create({ ...buildDto(), hardwareConfig: { slideFamily: 'oculta' } }),
      ).rejects.toThrow(new BadRequestException('No slides with family oculta'));
    });

    it('update con hardwareConfig lo reemplaza; sin él conserva el guardado', async () => {
      const stored = { hingeId: OTHER_HINGE_ID, slideFamily: null, handleId: null };
      const { service, repository } = setup({ existing: true, hardware });
      repository.findById.mockResolvedValue(existingRow({ hardwareConfig: stored }));
      await service.update(FURNITURE_ID, { posX: 2 });
      expect(repository.update.mock.calls[0][1].hardwareConfig).toEqual(stored);
      expect(repository.update.mock.calls[0][1].schemaVersion).toBe(4);
      await service.update(FURNITURE_ID, {
        hardwareConfig: { hingeId: HINGE_ID, slideFamily: 'telescopica 45', handleId: null },
      });
      expect(repository.update.mock.calls[1][1].hardwareConfig).toEqual({
        hingeId: HINGE_ID,
        slideFamily: 'telescopica 45',
        handleId: null,
      });
    });
  });

  describe('laborMinutesOverride', () => {
    it('update con 120 y con null lo pasa al repositorio; sin el campo no lo toca', async () => {
      const { service, repository } = setup({ existing: true });
      await service.update(FURNITURE_ID, { laborMinutesOverride: 120 });
      expect(repository.update.mock.calls[0][1].laborMinutesOverride).toBe(120);
      await service.update(FURNITURE_ID, { laborMinutesOverride: null });
      expect(repository.update.mock.calls[1][1].laborMinutesOverride).toBeNull();
      await service.update(FURNITURE_ID, { posX: 1 });
      expect(repository.update.mock.calls[2][1].laborMinutesOverride).toBeUndefined();
    });

    it('create lo guarda si viene', async () => {
      const { service, repository } = setup({});
      await service.create({ ...buildDto(), laborMinutesOverride: 90 });
      expect(repository.create.mock.calls[0][0].laborMinutesOverride).toBe(90);
    });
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

  describe('getProjectCutList', () => {
    it('responde 404 si el proyecto no existe', async () => {
      const { service } = setup({ project: false });
      await expect(service.getProjectCutList(PROJECT_ID)).rejects.toThrow(
        new NotFoundException(`Project with id ${PROJECT_ID} not found`),
      );
    });

    it('agrupa dos muebles iguales con cantidad 2 y devuelve el resumen', async () => {
      const { service, repository } = setup({});
      const other = '77777777-7777-4777-8777-777777777777';
      repository.findAllByProject.mockResolvedValue([existingRow(), existingRow({ id: other })]);
      const { rows, summary } = await service.getProjectCutList(PROJECT_ID);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.qty % 2 === 0)).toBe(true);
      expect(rows.every((r) => r.moduleIds.length === 2)).toBe(true);
      expect(summary.totalAreaM2).toBeGreaterThan(0);
      expect(summary.materials.length).toBeGreaterThan(0);
    });

    it('suma los herrajes de todos los muebles del proyecto', async () => {
      const { service, repository } = setup({
        hardware: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            name: 'Bisagra',
            kind: 'hinge',
            price: '100',
            unit: 'unit',
            lengthM: null,
            family: null,
            sideClearanceM: null,
          },
        ],
      });
      const door = { c1: [{ id: 'z1', height: 0.8, kind: 'door', hinge: 'left' }] };
      const other = '77777777-7777-4777-8777-777777777777';
      repository.findAllByProject.mockResolvedValue([
        existingRow({ fronts: door }),
        existingRow({ id: other, fronts: door }),
      ]);
      const { hardware } = await service.getProjectCutList(PROJECT_ID);
      const hinges = hardware.find((h) => h.kind === 'hinge');
      expect(hinges?.qty).toBeGreaterThanOrEqual(4);
      expect(hinges?.qty! % 2).toBe(0);
    });

    it('un proyecto sin muebles devuelve filas vacías y totales en cero', async () => {
      const { service } = setup({});
      const { rows, summary, hardware } = await service.getProjectCutList(PROJECT_ID);
      expect(rows).toEqual([]);
      expect(hardware).toEqual([]);
      expect(summary.totalAreaM2).toBe(0);
      expect(summary.totalEdgeMeters).toBe(0);
    });
  });

  describe('getProjectCutLayout', () => {
    it('responde 404 si el proyecto no existe', async () => {
      const { service } = setup({ project: false });
      await expect(service.getProjectCutLayout(PROJECT_ID)).rejects.toThrow(
        new NotFoundException(`Project with id ${PROJECT_ID} not found`),
      );
    });

    it('un proyecto sin muebles devuelve los ajustes y ningún grupo', async () => {
      const { service } = setup({});
      await expect(service.getProjectCutLayout(PROJECT_ID)).resolves.toEqual({
        settings: { sawKerfM: 0.004, boardTrimM: 0.01 },
        groups: [],
      });
    });

    it('arma un grupo por material con nombre, piezas por ref y costo en string', async () => {
      const { service, repository } = setup({ materials: [MATERIAL_ID] });
      repository.findAllByProject.mockResolvedValue([existingRow()]);
      const { settings, groups } = await service.getProjectCutLayout(PROJECT_ID);
      expect(settings).toEqual({ sawKerfM: 0.004, boardTrimM: 0.01 });
      expect(groups).toHaveLength(1);
      const [group] = groups;
      expect(group.materialId).toBe(MATERIAL_ID);
      expect(group.materialName).toBe(`Mat ${MATERIAL_ID}`);
      expect(group.sheet).toEqual({ lengthM: 2.75, widthM: 1.83 });
      expect(group.sheets).toHaveLength(1);
      expect(group.sheetsCost).toBe('120780.00');
      const refs = Object.keys(group.pieceNumbers);
      expect(refs.length).toBeGreaterThan(0);
      expect(Object.keys(group.pieces).sort()).toEqual([...refs].sort());
      expect(group.pieces[refs[0]]).toEqual(
        expect.objectContaining({
          moduleId: FURNITURE_ID,
          label: expect.any(String),
          lengthM: expect.any(Number),
          widthM: expect.any(Number),
          grain: null,
        }),
      );
    });

    it('usa la sierra y el refilado del proyecto', async () => {
      const { service, prisma } = setup({});
      prisma.project.findUnique.mockResolvedValue({
        id: PROJECT_ID,
        sawKerfM: 0.002,
        boardTrimM: 0.02,
      });
      const { settings } = await service.getProjectCutLayout(PROJECT_ID);
      expect(settings).toEqual({ sawKerfM: 0.002, boardTrimM: 0.02 });
    });
  });

  describe('getProjectLabels', () => {
    it('responde 404 si el proyecto no existe', async () => {
      const { service } = setup({ project: false });
      await expect(service.getProjectLabels(PROJECT_ID)).rejects.toThrow(
        new NotFoundException(`Project with id ${PROJECT_ID} not found`),
      );
    });

    it('un proyecto sin muebles devuelve el nombre y ninguna etiqueta', async () => {
      const { service } = setup({});
      await expect(service.getProjectLabels(PROJECT_ID)).resolves.toEqual({
        projectName: 'Cocina',
        labels: [],
      });
    });

    it('arma una etiqueta por pieza del plan, con su código', async () => {
      const { service, repository } = setup({ materials: [MATERIAL_ID] });
      repository.findAllByProject.mockResolvedValue([existingRow()]);
      const { projectName, labels } = await service.getProjectLabels(PROJECT_ID);
      const { groups } = await service.getProjectCutLayout(PROJECT_ID);
      expect(projectName).toBe('Cocina');
      expect(labels).toHaveLength(Object.keys(groups[0].pieceNumbers).length);
      expect(labels[0]).toEqual(
        expect.objectContaining({
          code: `1-${labels[0].pieceNumber}`,
          moduleId: FURNITURE_ID,
          materialName: `Mat ${MATERIAL_ID}`,
          sheetIndex: 1,
          sheetCount: 1,
        }),
      );
    });
  });

  describe('getProjectCncExport', () => {
    it('responde 404 si el proyecto no existe', async () => {
      const { service } = setup({ project: false });
      await expect(service.getProjectCncExport(PROJECT_ID)).rejects.toThrow(
        new NotFoundException(`Project with id ${PROJECT_ID} not found`),
      );
    });

    it('responde 400 si el proyecto no tiene muebles', async () => {
      const { service } = setup({});
      await expect(service.getProjectCncExport(PROJECT_ID)).rejects.toThrow(
        new BadRequestException('Project has no furniture'),
      );
    });

    it('arma el ZIP con LEEME, una placa por placa y una pieza por pieza', async () => {
      const { service, repository } = setup({ materials: [MATERIAL_ID] });
      repository.findAllByProject.mockResolvedValue([existingRow()]);
      const { fileName, data } = await service.getProjectCncExport(PROJECT_ID);
      const { groups } = await service.getProjectCutLayout(PROJECT_ID);
      const names = Object.keys(unzipSync(data));
      expect(fileName).toBe('cocina-cnc.zip');
      expect(names).toContain('LEEME.txt');
      expect(names.filter((n) => n.startsWith('placas/'))).toHaveLength(
        groups.reduce((n, g) => n + g.sheets.length, 0),
      );
      expect(names.filter((n) => n.startsWith('piezas/'))).toHaveLength(
        groups.reduce((n, g) => n + Object.keys(g.pieceNumbers).length, 0),
      );
    });
  });

  describe('stock del taller (spec 011)', () => {
    const OFFCUT = {
      id: 'of1',
      materialId: MATERIAL_ID,
      lengthM: 2.75,
      widthM: 1.8,
      qty: 1,
      note: null,
      sourceProjectId: null,
    };

    /** Proyecto con un mueble canteado y 100 m de canto en stock. */
    async function setupStock(options: {
      useStock: boolean;
      consumption?: unknown;
      sheets?: number;
      offcuts?: unknown[];
    }) {
      const context = setup({ materials: [MATERIAL_ID], edges: [EDGE_ID] });
      const { prisma, repository } = context;
      repository.findAllByProject.mockResolvedValue([
        existingRow({ edgeConfig: { defaultEdgeBandingId: EDGE_ID, overrides: {} } }),
      ]);
      prisma.project.findUnique.mockResolvedValue({
        id: PROJECT_ID,
        name: 'Cocina',
        sawKerfM: 0.004,
        boardTrimM: 0.01,
        useStock: options.useStock,
        stockConsumption: options.consumption ?? null,
      });
      const [material] = await prisma.material.findMany();
      prisma.material.findMany.mockResolvedValue([
        { ...material, stockSheets: options.sheets ?? 0 },
      ]);
      const [edge] = await prisma.edgeBanding.findMany();
      prisma.edgeBanding.findMany.mockResolvedValue([{ ...edge, stockMeters: 100 }]);
      const offcut = { findMany: jest.fn().mockResolvedValue(options.offcuts ?? []) };
      Object.assign(prisma, { offcut });
      return { ...context, offcut };
    }

    /** Lo que responden los cuatro GET del plan. */
    async function fourGets(service: FurnitureService) {
      const { groups } = await service.getProjectCutLayout(PROJECT_ID);
      const { labels } = await service.getProjectLabels(PROJECT_ID);
      const order = await service.getPurchaseOrder(PROJECT_ID);
      const { data } = await service.getProjectCncExport(PROJECT_ID);
      const lines = order.groups.flatMap((g) => g.lines);
      return {
        group: groups[0],
        sheetKinds: [...new Set(labels.map((l) => l.sheetKind))],
        board: lines.find((l) => l.kind === 'board')!,
        edge: lines.find((l) => l.kind === 'edge')!,
        sheetFiles: Object.keys(unzipSync(data)).filter((n) => n.startsWith('placas/')),
      };
    }

    it('con la placa del stock, los cuatro GET la usan y no se compra', async () => {
      const { service } = await setupStock({ useStock: true, sheets: 1 });
      const { group, sheetKinds, board, edge, sheetFiles } = await fourGets(service);
      expect(group).toMatchObject({ newSheets: 0, stockSheetsUsed: 1, offcutsUsed: 0 });
      expect(group.sheetsCost).toBe('0.00');
      expect(sheetKinds).toEqual(['stockSheet']);
      expect(board).toMatchObject({ neededQty: 1, fromStockQty: 1, buyQty: 0 });
      expect(edge.fromStockQty).toBe(edge.neededQty);
      expect(edge.buyQty).toBe(0);
      expect(sheetFiles).toEqual([expect.stringMatching(/-placa-1\.dxf$/)]);
    });

    it('con un retazo, los cuatro GET cortan en él', async () => {
      const { service, offcut } = await setupStock({ useStock: true, offcuts: [OFFCUT] });
      const { group, sheetKinds, board, sheetFiles } = await fourGets(service);
      expect(offcut.findMany).toHaveBeenCalled();
      expect(group).toMatchObject({ newSheets: 0, stockSheetsUsed: 0, offcutsUsed: 1 });
      expect(group.sheets[0].source).toEqual({ kind: 'offcut', offcutId: 'of1' });
      expect(sheetKinds).toEqual(['offcut']);
      expect(board).toMatchObject({ neededQty: 0, buyQty: 0, offcutsUsed: 1 });
      expect(sheetFiles).toEqual([expect.stringMatching(/-retazo-1\.dxf$/)]);
    });

    it('con un descuento hecho usan la foto, no el stock actual', async () => {
      const consumption = {
        consumedAt: '2026-12-26T00:00:00.000Z',
        stock: { [MATERIAL_ID]: { sheets: 0, offcuts: [OFFCUT] } },
        edges: {},
        hardware: {},
        createdOffcuts: [],
      };
      const { service, offcut } = await setupStock({ useStock: true, consumption, sheets: 5 });
      const { group, sheetKinds, edge, sheetFiles } = await fourGets(service);
      expect(offcut.findMany).not.toHaveBeenCalled();
      expect(group).toMatchObject({ newSheets: 0, stockSheetsUsed: 0, offcutsUsed: 1 });
      expect(sheetKinds).toEqual(['offcut']);
      expect(edge.fromStockQty).toBe(0);
      expect(sheetFiles).toEqual([expect.stringMatching(/-retazo-1\.dxf$/)]);
    });

    it('sin useStock no leen los retazos ni usan el stock', async () => {
      const { service, offcut } = await setupStock({
        useStock: false,
        sheets: 1,
        offcuts: [OFFCUT],
      });
      const { group, sheetKinds, board, edge } = await fourGets(service);
      expect(offcut.findMany).not.toHaveBeenCalled();
      expect(group).toMatchObject({ newSheets: 1, stockSheetsUsed: 0, offcutsUsed: 0 });
      expect(group.sheetsCost).toBe('120780.00');
      expect(sheetKinds).toEqual(['new']);
      expect(board).toMatchObject({ fromStockQty: 0, buyQty: 1 });
      expect(edge.fromStockQty).toBe(0);
    });
  });
});
