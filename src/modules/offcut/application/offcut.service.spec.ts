import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Material, Offcut } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { MaterialRepository } from '../../material/domain/material.repository';
import { CreateOffcutData, OffcutRepository, UpdateOffcutData } from '../domain/offcut.repository';
import { PrismaOffcutRepository } from '../infrastructure/prisma-offcut.repository';
import { OffcutService } from './offcut.service';

const PLAIN_ID = '11111111-1111-4111-8111-111111111111';
const GRAIN_ID = '22222222-2222-4222-8222-222222222222';
const MISSING_ID = '99999999-9999-4999-8999-999999999999';

/** Placas guardadas con las medidas al revés: el largo es la mayor. */
const MATERIALS = [
  { id: PLAIN_ID, boardWidth: 1.83, boardHeight: 2.75, hasGrain: false, price: 1 },
  { id: GRAIN_ID, boardWidth: 1.83, boardHeight: 2.75, hasGrain: true, price: 1 },
] as unknown as Material[];

const materials = {
  findById: async (id: string) => MATERIALS.find((m) => m.id === id) ?? null,
} as unknown as MaterialRepository;

function row(id: string, materialId: string, lengthM: number, widthM: number): Offcut {
  return {
    id,
    materialId,
    lengthM,
    widthM,
    qty: 1,
    note: null,
    sourceProjectId: null,
    createdAt: new Date(0),
  };
}

class InMemoryOffcutRepository extends OffcutRepository {
  readonly offcuts = new Map<string, Offcut>();
  private nextId = 1;

  async create(data: CreateOffcutData): Promise<Offcut> {
    const offcut: Offcut = {
      ...row(`o${this.nextId++}`, data.materialId, data.lengthM, data.widthM),
      qty: data.qty ?? 1,
      note: data.note ?? null,
    };
    this.offcuts.set(offcut.id, offcut);
    return offcut;
  }

  async findAll(): Promise<Offcut[]> {
    return [...this.offcuts.values()];
  }

  async findById(id: string): Promise<Offcut | null> {
    return this.offcuts.get(id) ?? null;
  }

  async update(id: string, data: UpdateOffcutData): Promise<Offcut> {
    const updated = { ...this.offcuts.get(id)!, ...data };
    this.offcuts.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.offcuts.delete(id);
  }
}

function setup() {
  const repository = new InMemoryOffcutRepository();
  return { repository, service: new OffcutService(repository, materials) };
}

describe('OffcutService', () => {
  it('crea, lee, actualiza y borra un retazo, sin tomar sourceProjectId de la entrada', async () => {
    const { service, repository } = setup();
    const dto = { materialId: PLAIN_ID, lengthM: 0.9, widthM: 0.6, qty: 2, note: 'estante' };
    const created = await service.create({ ...dto, sourceProjectId: MISSING_ID } as typeof dto);

    expect(created).toMatchObject({ ...dto, sourceProjectId: null });
    await expect(service.findOne(created.id)).resolves.toMatchObject(dto);
    await expect(service.update(created.id, { note: null })).resolves.toMatchObject({
      qty: 2,
      note: null,
    });
    await service.remove(created.id);
    expect(repository.offcuts.size).toBe(0);
  });

  it('acepta los lados límite de la placa', async () => {
    const { service } = setup();
    const valid = [
      { materialId: PLAIN_ID, lengthM: 0.15, widthM: 0.15 },
      { materialId: PLAIN_ID, lengthM: 2.75, widthM: 2.75 },
      { materialId: GRAIN_ID, lengthM: 2.75, widthM: 1.83 },
    ];
    for (const dto of valid) {
      await expect(service.create(dto)).resolves.toMatchObject(dto);
    }
  });

  it('responde 400 con tablero inexistente o medidas fuera de la placa', async () => {
    const { service, repository } = setup();
    const invalid = [
      { materialId: MISSING_ID, lengthM: 0.9, widthM: 0.6 },
      { materialId: PLAIN_ID, lengthM: 0.1, widthM: 0.6 },
      { materialId: PLAIN_ID, lengthM: 0.9, widthM: 0.1 },
      { materialId: PLAIN_ID, lengthM: 2.8, widthM: 0.6 },
      { materialId: GRAIN_ID, lengthM: 0.9, widthM: 1.9 },
    ];
    for (const dto of invalid) {
      await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(repository.offcuts.size).toBe(0);
  });

  it('en un PATCH valida la fila como va a quedar', async () => {
    const { service, repository } = setup();
    const { id } = await service.create({ materialId: PLAIN_ID, lengthM: 0.9, widthM: 1.9 });
    const update = jest.spyOn(repository, 'update');

    // El ancho guardado no entra en un tablero con veta.
    await expect(service.update(id, { materialId: GRAIN_ID })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.update(id, { materialId: MISSING_ID })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.update(id, { lengthM: 0.1 })).rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();

    await expect(service.update(id, { materialId: GRAIN_ID, widthM: 0.6 })).resolves.toMatchObject({
      materialId: GRAIN_ID,
      lengthM: 0.9,
      widthM: 0.6,
    });
  });

  it('responde 404 en findOne, update y remove de un retazo inexistente', async () => {
    const { service, repository } = setup();
    const remove = jest.spyOn(repository, 'delete');
    const update = jest.spyOn(repository, 'update');
    const notFound = new NotFoundException(`Offcut with id ${MISSING_ID} not found`);

    await expect(service.findOne(MISSING_ID)).rejects.toThrow(notFound);
    await expect(service.update(MISSING_ID, { qty: 2 })).rejects.toThrow(notFound);
    await expect(service.remove(MISSING_ID)).rejects.toThrow(notFound);
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('lista por tablero en el orden del catálogo, área e id, con filtro opcional', async () => {
    // Orden que devuelve la base: tablero (nombre, id) e id.
    const rows = [
      row('a', GRAIN_ID, 1, 1),
      row('b', GRAIN_ID, 0.5, 0.5),
      row('c', PLAIN_ID, 1.2, 0.8),
      row('d', PLAIN_ID, 0.9, 0.6),
      row('e', PLAIN_ID, 0.6, 0.9),
    ];
    const findMany = jest.fn().mockResolvedValue(rows);
    const prisma = { offcut: { findMany } } as unknown as PrismaService;
    const service = new OffcutService(new PrismaOffcutRepository(prisma), materials);

    const listed = await service.findAll();

    expect(listed.map((o) => o.id)).toEqual(['b', 'a', 'd', 'e', 'c']);
    expect(findMany).toHaveBeenLastCalledWith({
      where: { materialId: undefined },
      orderBy: [{ material: { name: 'asc' } }, { materialId: 'asc' }, { id: 'asc' }],
    });

    await service.findAll(PLAIN_ID);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { materialId: PLAIN_ID } }),
    );
  });
});
