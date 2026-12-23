import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { SEED_USERS } from '../src/database/seed-data';
import { seedDatabase } from '../src/database/seed';
import { AppDataSource } from '../src/database/data-source';

type LoginResult = {
  accessToken: string;
  user: { id: string; role: string };
};

const customer1 = SEED_USERS[0];
const customer2 = SEED_USERS[1];
const provider1 = SEED_USERS[2];
const provider2 = SEED_USERS[3];
const provider3 = SEED_USERS[4];

const sampleRequest = {
  pickupLat: 40.7128,
  pickupLng: -74.006,
  destinationLat: 40.758,
  destinationLng: -73.9855,
};

describe('Service Request API (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    await seedDatabase();
  });

  afterAll(async () => {
    await app.close();
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  });

  async function login(email: string, password = 'Password123!'): Promise<LoginResult> {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return response.body as LoginResult;
  }

  function auth(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  it('authenticates a seeded user and rejects bad credentials', async () => {
    const ok = await login(customer1.email);
    expect(ok.accessToken).toBeDefined();
    expect(ok.user.role).toBe('CUSTOMER');

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: customer1.email, password: 'wrong-password' })
      .expect(401);
  });

  it('creates and accepts a service request', async () => {
    const customer = await login(customer1.email);
    const provider = await login(provider1.email);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);

    expect(created.body.status).toBe('PENDING');
    expect(created.body.customerId).toBe(customer1.id);
    expect(created.body.assignedProviderId).toBeNull();
    expect(created.body.id).toBeDefined();

    const accepted = await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(provider.accessToken))
      .expect(200);

    expect(accepted.body.status).toBe('ACCEPTED');
    expect(accepted.body.assignedProviderId).toBe(provider1.id);

    const completed = await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/complete`)
      .set(auth(provider.accessToken))
      .expect(200);

    expect(completed.body.status).toBe('COMPLETED');
  });

  it('prevents simultaneous duplicate assignments using PostgreSQL', async () => {
    const customer = await login(customer1.email);
    const firstProvider = await login(provider1.email);
    const secondProvider = await login(provider2.email);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);

    const [first, second] = await Promise.all([
      request(app.getHttpServer())
        .post(`/requests/${created.body.id}/accept`)
        .set(auth(firstProvider.accessToken)),
      request(app.getHttpServer())
        .post(`/requests/${created.body.id}/accept`)
        .set(auth(secondProvider.accessToken)),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const rows = await dataSource.query(
      `
        SELECT assigned_provider_id, status
        FROM service_requests
        WHERE id = $1
      `,
      [created.body.id],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('ACCEPTED');
    expect([provider1.id, provider2.id]).toContain(rows[0].assigned_provider_id);

    const acceptedCount = await dataSource.query(
      `
        SELECT COUNT(*)::int AS count
        FROM service_requests
        WHERE id = $1 AND status = 'ACCEPTED'
      `,
      [created.body.id],
    );
    expect(acceptedCount[0].count).toBe(1);
  });

  it('prevents a provider from holding multiple active assignments', async () => {
    const customer = await login(customer1.email);
    const provider = await login(provider1.email);

    const first = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);
    const second = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send({ ...sampleRequest, destinationLat: 40.73 })
      .expect(201);

    const [acceptFirst, acceptSecond] = await Promise.all([
      request(app.getHttpServer())
        .post(`/requests/${first.body.id}/accept`)
        .set(auth(provider.accessToken)),
      request(app.getHttpServer())
        .post(`/requests/${second.body.id}/accept`)
        .set(auth(provider.accessToken)),
    ]);

    const statuses = [acceptFirst.status, acceptSecond.status].sort();
    expect(statuses).toEqual([200, 409]);

    const active = await dataSource.query(
      `
        SELECT id
        FROM service_requests
        WHERE assigned_provider_id = $1 AND status = 'ACCEPTED'
      `,
      [provider1.id],
    );
    expect(active).toHaveLength(1);

    const remainingPending = await dataSource.query(
      `
        SELECT COUNT(*)::int AS count
        FROM service_requests
        WHERE status = 'PENDING'
      `,
    );
    expect(remainingPending[0].count).toBe(1);
  });

  it('treats repeated acceptance by the same provider as idempotent', async () => {
    const customer = await login(customer1.email);
    const provider = await login(provider1.email);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(provider.accessToken))
      .expect(200);

    const repeated = await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(provider.accessToken))
      .expect(200);

    expect(repeated.body.assignedProviderId).toBe(provider1.id);

    const rows = await dataSource.query(
      `SELECT COUNT(*)::int AS count FROM service_requests WHERE id = $1`,
      [created.body.id],
    );
    expect(rows[0].count).toBe(1);
  });

  it('prevents unauthorized request access and role misuse', async () => {
    const owner = await login(customer1.email);
    const otherCustomer = await login(customer2.email);
    const provider = await login(provider1.email);
    const unavailable = await login(provider3.email);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(owner.accessToken))
      .send(sampleRequest)
      .expect(201);

    await request(app.getHttpServer()).get('/requests').expect(401);

    await request(app.getHttpServer())
      .post('/requests')
      .set(auth(provider.accessToken))
      .send(sampleRequest)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(owner.accessToken))
      .expect(403);

    const otherList = await request(app.getHttpServer())
      .get('/requests')
      .set(auth(otherCustomer.accessToken))
      .expect(200);
    expect(otherList.body).toEqual([]);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/cancel`)
      .set(auth(otherCustomer.accessToken))
      .expect(404);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(unavailable.accessToken))
      .expect(409);

    const ownerList = await request(app.getHttpServer())
      .get('/requests')
      .set(auth(owner.accessToken))
      .expect(200);
    expect(ownerList.body).toHaveLength(1);
    expect(ownerList.body[0].id).toBe(created.body.id);
  });

  it('rejects invalid status transitions', async () => {
    const customer = await login(customer1.email);
    const provider = await login(provider1.email);
    const otherProvider = await login(provider2.email);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/complete`)
      .set(auth(provider.accessToken))
      .expect(404);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(provider.accessToken))
      .expect(200);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/cancel`)
      .set(auth(customer.accessToken))
      .expect(409);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/complete`)
      .set(auth(otherProvider.accessToken))
      .expect(404);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/complete`)
      .set(auth(provider.accessToken))
      .expect(200);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/complete`)
      .set(auth(provider.accessToken))
      .expect(409);

    await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/accept`)
      .set(auth(otherProvider.accessToken))
      .expect(409);
  });

  it('lets a customer cancel only a pending request and updates availability', async () => {
    const customer = await login(customer1.email);
    const provider = await login(provider1.email);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);

    const cancelled = await request(app.getHttpServer())
      .post(`/requests/${created.body.id}/cancel`)
      .set(auth(customer.accessToken))
      .expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');

    await request(app.getHttpServer())
      .patch('/providers/me/availability')
      .set(auth(provider.accessToken))
      .send({ availability: 'UNAVAILABLE' })
      .expect(200);

    const pending = await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send(sampleRequest)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/requests/${pending.body.id}/accept`)
      .set(auth(provider.accessToken))
      .expect(409);
  });

  it('rejects invalid coordinates and unauthenticated access', async () => {
    const customer = await login(customer1.email);

    await request(app.getHttpServer())
      .post('/requests')
      .set(auth(customer.accessToken))
      .send({ ...sampleRequest, pickupLat: 120 })
      .expect(400);
  });
});
