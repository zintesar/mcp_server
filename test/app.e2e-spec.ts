import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    process.env.NODE_ENV = 'test';
    process.env.PORT = '3000';
    process.env.HOST = '127.0.0.1';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.DB_CONNECTION = 'sqlite';
    process.env.DB_STORAGE = ':memory:';
    process.env.MCP_RESOURCE_URI = 'http://127.0.0.1:3000/mcp';
    process.env.OIDC_ISSUER = 'https://auth.example.com/realms/nec';

    const { AppModule } = await import('../src/app.module');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/health (GET)', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'nec-mcp-server',
      database: 'up',
      kill_switch: 'inactive',
    });
    expect(typeof res.body.timestamp).toBe('string');
  });
});
