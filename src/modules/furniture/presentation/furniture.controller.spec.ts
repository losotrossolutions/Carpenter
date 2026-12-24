import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'net';
import { FurnitureService } from '../application/furniture.service';
import { FurnitureController } from './furniture.controller';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';

describe('FurnitureController (orden de rutas)', () => {
  let app: INestApplication;
  let baseUrl: string;
  const service = {
    getProjectCutList: jest.fn().mockResolvedValue({ rows: [], summary: {}, hardware: [] }),
    getProjectCutLayout: jest.fn().mockResolvedValue({ settings: {}, groups: [] }),
    getProjectLabels: jest.fn().mockResolvedValue({ projectName: 'Cocina', labels: [] }),
    findOne: jest.fn(),
    findAllByProject: jest.fn().mockResolvedValue([]),
  };

  beforeAll(async () => {
    // @nestjs/testing is not installed: a minimal module built with NestFactory does the same.
    @Module({
      controllers: [FurnitureController],
      providers: [{ provide: FurnitureService, useValue: service }],
    })
    class TestModule {}
    app = await NestFactory.create(TestModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    // Ephemeral port on loopback, only for this test (supertest is not installed either).
    await app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.clearAllMocks());

  it('GET /furniture/cut-list llega a getProjectCutList y no a :id', async () => {
    const res = await fetch(`${baseUrl}/furniture/cut-list?projectId=${PROJECT_ID}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rows: [], summary: {}, hardware: [] });
    expect(service.getProjectCutList).toHaveBeenCalledWith(PROJECT_ID);
    expect(service.findOne).not.toHaveBeenCalled();
  });

  it('GET /furniture/cut-layout llega a getProjectCutLayout y no a :id', async () => {
    const res = await fetch(`${baseUrl}/furniture/cut-layout?projectId=${PROJECT_ID}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ settings: {}, groups: [] });
    expect(service.getProjectCutLayout).toHaveBeenCalledWith(PROJECT_ID);
    expect(service.findOne).not.toHaveBeenCalled();
    expect((await fetch(`${baseUrl}/furniture/cut-layout?projectId=abc`)).status).toBe(400);
  });

  it('GET /furniture/labels llega a getProjectLabels y no a :id', async () => {
    const res = await fetch(`${baseUrl}/furniture/labels?projectId=${PROJECT_ID}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ projectName: 'Cocina', labels: [] });
    expect(service.getProjectLabels).toHaveBeenCalledWith(PROJECT_ID);
    expect(service.findOne).not.toHaveBeenCalled();
    expect((await fetch(`${baseUrl}/furniture/labels?projectId=abc`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/furniture/labels`)).status).toBe(400);
    expect(service.getProjectLabels).toHaveBeenCalledTimes(1);
  });

  it('responde 400 si projectId no es un UUID o falta', async () => {
    expect((await fetch(`${baseUrl}/furniture/cut-list?projectId=abc`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/furniture/cut-list`)).status).toBe(400);
    expect(service.getProjectCutList).not.toHaveBeenCalled();
  });

  it('GET /furniture?projectId= sigue llegando a findAllByProject', async () => {
    const res = await fetch(`${baseUrl}/furniture?projectId=${PROJECT_ID}`);
    expect(res.status).toBe(200);
    expect(service.findAllByProject).toHaveBeenCalledWith(PROJECT_ID);
  });
});
