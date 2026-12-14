import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';
import { vi } from 'vitest';

describe('AppController', () => {
  let appController: AppController;
  let queryRaw: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryRaw = vi.fn().mockResolvedValue(1);

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: PrismaService, useValue: { $queryRaw: queryRaw } },
      ],
    })
      .compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('reports a successful database check', async () => {
      const health = await appController.getHealth();

      expect(health).toMatchObject({
        status: 'ok',
        service: 'Elroi Events API',
        database: 'connected',
      });
      expect(new Date(health.timestamp).toISOString()).toBe(health.timestamp);
      expect(queryRaw).toHaveBeenCalledOnce();
    });

    it('reports database failures as service unavailable', async () => {
      queryRaw.mockRejectedValue(new Error('database unavailable'));

      await expect(appController.getHealth()).rejects.toMatchObject({
        status: 503,
        response: {
          status: 'error',
          service: 'Elroi Events API',
          database: 'disconnected',
          message: 'Database connection failed',
        },
      });
    });
  });
});
