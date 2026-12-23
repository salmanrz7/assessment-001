import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSchema1734960000000 implements MigrationInterface {
  name = 'InitSchema1734960000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TYPE user_role AS ENUM ('CUSTOMER', 'SERVICE_PROVIDER')
    `);
    await queryRunner.query(`
      CREATE TYPE availability_status AS ENUM ('AVAILABLE', 'UNAVAILABLE')
    `);
    await queryRunner.query(`
      CREATE TYPE request_status AS ENUM ('PENDING', 'ACCEPTED', 'COMPLETED', 'CANCELLED')
    `);

    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(255) NOT NULL,
        password_hash varchar(255) NOT NULL,
        name varchar(120) NOT NULL,
        role user_role NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT users_email_unique UNIQUE (email)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE provider_profiles (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        availability availability_status NOT NULL DEFAULT 'UNAVAILABLE',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE service_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id uuid NOT NULL REFERENCES users(id),
        pickup_lat numeric(9,6) NOT NULL,
        pickup_lng numeric(9,6) NOT NULL,
        destination_lat numeric(9,6) NOT NULL,
        destination_lng numeric(9,6) NOT NULL,
        assigned_provider_id uuid REFERENCES users(id),
        status request_status NOT NULL DEFAULT 'PENDING',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT service_requests_pickup_lat_chk CHECK (pickup_lat BETWEEN -90 AND 90),
        CONSTRAINT service_requests_pickup_lng_chk CHECK (pickup_lng BETWEEN -180 AND 180),
        CONSTRAINT service_requests_destination_lat_chk CHECK (destination_lat BETWEEN -90 AND 90),
        CONSTRAINT service_requests_destination_lng_chk CHECK (destination_lng BETWEEN -180 AND 180),
        CONSTRAINT service_requests_assignment_chk CHECK (
          (status IN ('PENDING', 'CANCELLED') AND assigned_provider_id IS NULL)
          OR (status IN ('ACCEPTED', 'COMPLETED') AND assigned_provider_id IS NOT NULL)
        )
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX service_requests_one_active_assignment_per_provider
      ON service_requests (assigned_provider_id)
      WHERE status = 'ACCEPTED' AND assigned_provider_id IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE INDEX service_requests_customer_id_idx ON service_requests (customer_id)
    `);
    await queryRunner.query(`
      CREATE INDEX service_requests_status_idx ON service_requests (status)
    `);
    await queryRunner.query(`
      CREATE INDEX service_requests_assigned_provider_id_idx
      ON service_requests (assigned_provider_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS service_requests`);
    await queryRunner.query(`DROP TABLE IF EXISTS provider_profiles`);
    await queryRunner.query(`DROP TABLE IF EXISTS users`);
    await queryRunner.query(`DROP TYPE IF EXISTS request_status`);
    await queryRunner.query(`DROP TYPE IF EXISTS availability_status`);
    await queryRunner.query(`DROP TYPE IF EXISTS user_role`);
  }
}
