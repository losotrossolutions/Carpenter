import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateProjectDto } from './create-project.dto';
import { UpdateProjectDto } from './update-project.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

function create(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: CreateProjectDto });
}

function update(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateProjectDto });
}

describe('CreateProjectDto / UpdateProjectDto: ajustes de corte', () => {
  it('acepta valores válidos y los límites exactos', async () => {
    await expect(create({ name: 'P' })).resolves.toBeDefined();
    await expect(create({ name: 'P', sawKerfM: 0.004, boardTrimM: 0.01 })).resolves.toBeDefined();
    await expect(update({ sawKerfM: 0, boardTrimM: 0 })).resolves.toBeDefined();
    await expect(update({ sawKerfM: 0.01, boardTrimM: 0.05 })).resolves.toBeDefined();
    await expect(update({})).resolves.toBeDefined();
  });

  it('rechaza una sierra de 0,02 y un refilado de 0,06', async () => {
    await expect(update({ sawKerfM: 0.02 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(update({ boardTrimM: 0.06 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(create({ name: 'P', sawKerfM: 0.02 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza valores negativos', async () => {
    await expect(update({ sawKerfM: -0.001 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(update({ boardTrimM: -0.001 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza null en el PATCH', async () => {
    await expect(update({ sawKerfM: null })).rejects.toBeInstanceOf(BadRequestException);
    await expect(update({ boardTrimM: null })).rejects.toBeInstanceOf(BadRequestException);
  });
});
