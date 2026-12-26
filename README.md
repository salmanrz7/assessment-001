# Service Request and Assignment Backend

Assessment ID: **BE-ASMT-001**

Backend API where customers create service requests and available service providers accept and complete them.

## Contents

1. [Application setup and execution](#1-application-setup-and-execution)
2. [Automated testing and results](#2-automated-testing-and-results)
3. [Concurrency and duplicate assignment prevention](#3-concurrency-and-duplicate-assignment-prevention)
4. [Known limitations and assumptions](#4-known-limitations-and-assumptions)
5. [AI tools disclosure](#5-ai-tools-disclosure)

## 1. Application setup and execution

### Prerequisites

- Node.js 20.19+ or 22+
- npm
- Docker and Docker Compose, or another local PostgreSQL 16 instance

### Start PostgreSQL

```bash
docker compose up -d
```

Compose publishes Postgres on host port **5433** so it does not collide with a local Postgres on 5432. It creates:

- `service_requests` for local development
- `service_requests_test` for automated tests

If a container named `be-asmt-001-postgres` already exists from an earlier run:

```bash
docker start be-asmt-001-postgres
```

### Configure environment

```bash
cp .env.example .env
```

Set `JWT_SECRET` to a long random string before any shared use. Do not point `DATABASE_URL` at a production database. Seed and test reset scripts refuse production mode, remote hosts, and unknown database names.

### Install, migrate, seed, and run

```bash
npm install
npm run db:setup
npm run start:dev
```

Production-style start after a build:

```bash
npm run build
npm run db:migrate:prod
npm run start:prod
```

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/docs`
- Health: `http://localhost:3000/health`

### Seeded test accounts

Password for every account: `Password123!`

| Email | Role | Initial availability |
|---|---|---|
| customer1@example.com | Customer | — |
| customer2@example.com | Customer | — |
| provider1@example.com | Service Provider | Available |
| provider2@example.com | Service Provider | Available |
| provider3@example.com | Service Provider | Unavailable |

These credentials are local sample data only.

### API

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/login` | Public | Authenticate a seeded user |
| PATCH | `/providers/me/availability` | Provider | Set `AVAILABLE` or `UNAVAILABLE` |
| POST | `/requests` | Customer | Create a pending request |
| GET | `/requests` | Customer or provider | List authorized or eligible requests |
| POST | `/requests/:id/accept` | Provider | Accept a pending request |
| POST | `/requests/:id/complete` | Provider | Complete an assigned request |
| POST | `/requests/:id/cancel` | Customer | Cancel own pending request |

`GET /requests` returns:

- customers: only their own requests
- available providers: pending requests plus requests assigned to them
- unavailable providers: only requests assigned to them

Unrelated users receive `404` for another user's request so request IDs are not confirmed.

### Example calls

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"customer1@example.com","password":"Password123!"}' \
  | jq -r .accessToken)

curl -X POST http://localhost:3000/requests \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"pickupLat":40.7128,"pickupLng":-74.0060,"destinationLat":40.7580,"destinationLng":-73.9855}'
```

```bash
PROVIDER=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"provider1@example.com","password":"Password123!"}' \
  | jq -r .accessToken)

curl -X PATCH http://localhost:3000/providers/me/availability \
  -H "Authorization: Bearer $PROVIDER" \
  -H 'Content-Type: application/json' \
  -d '{"availability":"AVAILABLE"}'
```

## 2. Automated testing and results

Tests run against the dedicated PostgreSQL database `service_requests_test`. They do not use the development database.

```bash
docker start be-asmt-001-postgres   # or: docker compose up -d
npm run test:e2e
```

The suite covers:

- successful request creation and acceptance
- simultaneous duplicate assignment using the real database
- one active assignment per provider
- unauthorized request access
- invalid status transitions
- seed/test reset safety checks

### Latest local result

Run on 24 December 2026 against PostgreSQL 16:

```text
Test Suites: 2 passed, 2 total
Tests:       14 passed, 14 total
Snapshots:   0 total
```

| Suite | Result |
|---|---|
| `test/app.e2e-spec.ts` | Passed |
| `test/db-safety.e2e-spec.ts` | Passed |

Covered cases:

- authenticate a seeded user and reject bad credentials
- create and accept a service request
- prevent simultaneous duplicate assignments using PostgreSQL
- prevent a provider from holding multiple active assignments
- treat repeated acceptance by the same provider as idempotent
- prevent unauthorized request access and role misuse
- reject invalid status transitions
- cancel only a pending request and update provider availability
- reject invalid coordinates
- allow reset only for the local assessment test database
- refuse reset in production mode
- refuse reset on a remote host
- refuse reset of an unknown database name
- refuse to let tests reset the development database

### Seed and test database safety

`npm run db:seed` and the e2e suite delete and recreate sample rows. Those scripts now refuse to run unless all of the following are true:

- `NODE_ENV` is not `production`
- the database host is local (`localhost`, `127.0.0.1`, `::1`, or `postgres`)
- the database name is `service_requests` or `service_requests_test`
- tests reset only `service_requests_test`

A mistaken `DATABASE_URL` pointing at production, a remote host, or another local database such as `ezra_ai` exits without deleting data.

## 3. Concurrency and duplicate assignment prevention

Assignment is decided in PostgreSQL, not only in application memory.

1. **Transaction + row locks.** Accepting a request runs in one transaction. The provider profile is locked with `SELECT ... FOR UPDATE`, then the request row is locked the same way. Concurrent accepts serialize on those rows.
2. **Conditional update.** The assignment write is:

   ```sql
   UPDATE service_requests
   SET status = 'ACCEPTED', assigned_provider_id = $provider, updated_at = now()
   WHERE id = $id AND status = 'PENDING' AND assigned_provider_id IS NULL
   ```

   If two providers accept the same pending request, only one update matches a row.
3. **Partial unique index.** A provider can have at most one `ACCEPTED` request:

   ```sql
   CREATE UNIQUE INDEX service_requests_one_active_assignment_per_provider
   ON service_requests (assigned_provider_id)
   WHERE status = 'ACCEPTED' AND assigned_provider_id IS NOT NULL;
   ```

   If two accepts for the same provider race, the database rejects the second write.
4. **Check constraint.** `PENDING`/`CANCELLED` rows must have a null provider; `ACCEPTED`/`COMPLETED` rows must have a provider.
5. **Idempotent retry.** If the same provider accepts a request they already hold, the API returns the existing assignment and does not insert a second one.

### Request lifecycle

| From | To | Who |
|---|---|---|
| `PENDING` | `ACCEPTED` | Available provider with no active assignment |
| `PENDING` | `CANCELLED` | Requesting customer |
| `ACCEPTED` | `COMPLETED` | Assigned provider |

Any other transition is rejected with `409 Conflict`.

## 4. Known limitations and assumptions

- Registration and password recovery are out of scope; accounts are seeded.
- A provider may change availability while holding an accepted request; they still cannot accept another request until the current one is completed.
- Customers cannot cancel an accepted request.
- Completing a request does not automatically change provider availability.
- Geolocation matching, Redis, and WebSockets are not implemented.
- `synchronize` is disabled; schema changes go through migrations.
- Seed data is for local assessment use only and is not a production bootstrap.
- The API has no frontend and is not deployed.
- 
## 5. AI tools disclosure

Cursor (Grok) was used to scaffold the NestJS project, implement the API, write tests, add seed/test database safety checks, and draft this README. The assignment rules, locking strategy, schema constraints, and documentation were reviewed against the assessment requirements.
## Stack

- Node.js, NestJS 11, TypeScript
- PostgreSQL
- TypeORM (SQL migrations, no schema synchronize)
- JWT authentication, class-validator, Swagger
