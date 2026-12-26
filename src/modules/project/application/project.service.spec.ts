import { ConflictException, NotFoundException } from '@nestjs/common';
import { ProjectRepository } from '../domain/project.repository';
import { ProjectService } from './project.service';

const ID = '11111111-1111-4111-8111-111111111111';
const CONSUMPTION = { consumedAt: '2026-12-26T00:00:00.000Z' };

function setup(project: { useStock: boolean; stockConsumption: unknown } | null) {
  const repository = {
    findById: jest.fn().mockResolvedValue(project && { id: ID, ...project }),
    update: jest.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
    updateUnconsumed: jest.fn().mockImplementation((id, data) => Promise.resolve({ id, ...data })),
  };
  const service = new ProjectService(repository as unknown as ProjectRepository);
  return { service, repository };
}

describe('ProjectService.useStock', () => {
  it('cambia useStock sin descuento hecho', async () => {
    const { service, repository } = setup({ useStock: false, stockConsumption: null });
    await service.update(ID, { useStock: true });
    expect(repository.updateUnconsumed).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ useStock: true }),
    );
  });

  it('responde 409 si cambia useStock con un descuento hecho', async () => {
    const { service, repository } = setup({ useStock: true, stockConsumption: CONSUMPTION });
    await expect(service.update(ID, { useStock: false })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('responde 409 si el descuento se confirma antes de escribir', async () => {
    const { service, repository } = setup({ useStock: true, stockConsumption: null });
    repository.updateUnconsumed.mockResolvedValue(null);
    await expect(service.update(ID, { useStock: false })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('con descuento acepta el mismo valor y los demás campos', async () => {
    const { service, repository } = setup({ useStock: true, stockConsumption: CONSUMPTION });
    await service.update(ID, { useStock: true, name: 'Cocina' });
    await service.update(ID, { name: 'Baño' });
    expect(repository.update).toHaveBeenCalledTimes(2);
  });

  it('responde 404 si el proyecto no existe', async () => {
    const { service } = setup(null);
    await expect(service.update(ID, { useStock: true })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
