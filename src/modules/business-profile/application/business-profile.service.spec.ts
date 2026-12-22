import { BusinessProfile } from '@prisma/client';
import {
  BusinessProfileRepository,
  UpdateBusinessProfileData,
} from '../domain/business-profile.repository';
import { BusinessProfileService } from './business-profile.service';

describe('BusinessProfileService', () => {
  const profile = { id: 'default', name: 'Mi taller' } as BusinessProfile;

  function setup() {
    const repo = {
      getOrCreateDefault: jest.fn().mockResolvedValue(profile),
      update: jest.fn().mockResolvedValue(profile),
    };
    const service = new BusinessProfileService(repo as unknown as BusinessProfileRepository);
    return { repo, service };
  }

  it('get devuelve el perfil, creando la fila por defecto si falta', async () => {
    const { repo, service } = setup();
    expect(await service.get()).toBe(profile);
    expect(repo.getOrCreateDefault).toHaveBeenCalledTimes(1);
  });

  it('update asegura la fila y pasa los datos al repositorio', async () => {
    const { repo, service } = setup();
    const data: UpdateBusinessProfileData = { name: 'Taller', phone: null };
    expect(await service.update(data)).toBe(profile);
    expect(repo.getOrCreateDefault).toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith(data);
  });
});
