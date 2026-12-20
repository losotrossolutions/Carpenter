import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateFurnitureDto } from './update-furniture.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

function run(payload: unknown) {
  return pipe.transform(payload, { type: 'body', metatype: UpdateFurnitureDto });
}

describe('UpdateFurnitureDto', () => {
  it('acepta un parcial válido', async () => {
    await expect(run({ width: 0.7 })).resolves.toBeDefined();
    await expect(run({})).resolves.toBeDefined();
  });

  it('rechaza null en width y en compartments', async () => {
    await expect(run({ width: null })).rejects.toBeInstanceOf(BadRequestException);
    await expect(run({ compartments: null })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sigue aceptando name null', async () => {
    await expect(run({ name: null })).resolves.toBeDefined();
  });
});
