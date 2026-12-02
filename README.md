# CoreLab LMS

A Learning Management System built as a third-year IT Bachelor school project.
Teachers/admins organise students into classes, assign them courses made of lessons
and exams, and follow their progress. Students read lessons, take exams and track
their own results.

**Admins can**

- import users, lessons (from HTML) and exams (from CSV)
- create classes, add students, assign courses and schedule lesson releases
- set exam pass thresholds and follow class and student progress

**Students can**

- browse their courses and read released lessons
- take multiple-choice exams and see their grades
- follow their progress and receive notifications

## Table of contents

- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Development](#development)
- [Tests](#tests)
- [API testing with Bruno](#api-testing-with-bruno)
- [Branches, CI/CD and releases](#branches-cicd-and-releases)
- [Troubleshooting](#troubleshooting)

## Tech stack

| Layer            | Technology                                                   |
| ---------------- | ------------------------------------------------------------ |
| Containerization | Docker & Docker Compose (Client & Server)                    |
| Server & client  | NodeJS 24.22.0, Typescript                                   |
| Database SQL     | MySQL 9.7.2                                                  |
| Database NoSQL   | MongoDB 9.0.4                                                |
| Server           | Fastify (REST API + WebSocket)                               |
| Validation       | Zod (requests, and OpenAPI docs generated from schemas)      |
| Client           | React, Vite, Tailwind CSS                                    |
| Client data      | TanStack Query (server state), React Router, React Hook Form |
| Tests            | Vitest (both sides), Testing Library (client)                |

Exact dependency versions are in each `package.json`.

## Getting started

Prerequisite: Docker installed and running. Nothing else (no Node) is needed on your machine.

```bash
cp .env.template .env      # then replace the values with yours
touch queries.sql          # dev helper file, see "How to test SQL queries"
docker compose up
```

Once it runs:

| What          | Where                                 |
| ------------- | ------------------------------------- |
| Client        | http://localhost:5173 (`CLIENT_PORT`) |
| API           | http://localhost:3000 (`SERVER_PORT`) |
| API docs      | http://localhost:3000/api/docs        |
| MySQL / Mongo | `localhost:3306` / `localhost:27017`  |

Useful commands:

```bash
docker compose up server      # start one service (and its dependencies)
docker compose down           # stop everything
docker compose down -v        # stop and delete the databases (volumes)
```

### Test accounts (dev stack only)

`seed.sql` creates two accounts the first time the database starts. They don't exist in
a released image.

| Role    | Email                  | Password           |
| ------- | ---------------------- | ------------------ |
| Admin   | admin.test@email.com   | CoreLab-Test-2026! |
| Student | student.test@email.com | CoreLab-Test-2026! |

## Project structure

### Server

```
server/
  src/<module>/               # one folder per feature
    <module>-routes.ts          HTTP endpoints
    <module>-schemas.ts         request validation (Zod)
    <module>-route-schemas.ts   OpenAPI documentation
    <module>-service.ts         business logic
    <module>-repository.ts      database access
    <module>-mapper.ts          database rows -> API objects
    <module>-types.ts, <module>-error.ts
  tests/<module>/             # mirrors src/
    <module>-service.test.ts              unit test
    <module>-repository.integration.test.ts   needs the databases
  tests/helpers/              # fixtures and app setup shared by tests
```

A request goes through the layers in one direction:

```mermaid
flowchart LR
    C[Client] -->|HTTP| R[routes]
    R -->|validates| S[schemas]
    R --> SV[service]
    SV --> RP[repository]
    RP --> M[(MySQL)]
    RP --> G[(MongoDB)]
```

#### Server architecture

![Server architecture](docs/architecture/server-architecture-diagram.png)

### Client

```
client/src/
  app/                  router, layouts, route guards
  components/           shared UI components
  features/<feature>/   pages, <feature>-api.ts (HTTP calls), use-*.ts (TanStack Query hooks)
  lib/                   API client, query client, helpers
  types/                 shared types
```

#### Client architecture

![Client architecture](docs/architecture/client-architecture-diagram.png)

### Design notes

- Passwords: argon2 (slow on purpose). Refresh tokens: SHA-256 (random, so no need).
- Auth: short-lived JWT access token (in memory) + refresh token (httpOnly cookie, stored hashed in MySQL).
- MySQL stores relational data; MongoDB stores lesson content. No ODM: official driver + validation in code.

## Development

`docker-compose.yml` defines the services. `docker-compose.override.yml` adds dev-only
things (published ports, source bind mounts, `seed.sql`, `queries.sql`) and is loaded
automatically by `docker compose up`. CI uses only `docker-compose.yml`.

Client and server share the same `Dockerfile`; each gets its own `package.json` from the
build context set in `docker-compose.yml`. Every port is set through environment variables
(see `.env.template`). `init.sql` and `mongo-db-init.js` run only once, at the first
container startup.

### Dependencies

Source folders are mounted into the containers, so `node_modules` also appears on your
machine (this is what makes your editor happy).

```bash
docker compose run --rm --no-deps <service> npm ci
```

Add a dependency. Packages with compiled code (like argon2) must be built for the
container's OS, not yours, so always install through the container:

```bash
docker compose run --rm <service> npm install <package>                # prod
docker compose exec <service> npm install --save-dev <package>         # dev
```

### How to test SQL queries

`queries.sql` is a git-ignored scratch file mounted in the database container.
Create it before the first `docker compose up` (see Getting started), then:

```bash
# interactive MySQL shell
docker compose exec sql-db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'

# run the content of queries.sql
docker compose exec sql-db sh -c 'mysql -t -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" < /queries.sql'
```

## Tests

Where tests live:

- **Server:** `server/tests/<module>/`, mirroring `server/src/`.
  `*.test.ts` are unit tests (no database); `*.integration.test.ts` need MySQL and MongoDB.
- **Client:** next to the file they test (`guards.tsx` / `guards.test.tsx`).

### Server and client

```bash
docker compose exec <service> npm run test                  # unit tests, once
docker compose exec <service> npm run test:watch            # on every save
docker compose exec <service> npm test -- --run <path>      # one file
docker compose exec <service> npm run test:coverage         # unit tests coverage
```

Replace `<service>` with `server` or `client`

### Server only

```bash
docker compose exec server npm run test:integration            # integration tests
docker compose exec server npm run test:integration:coverage   # integration tests coverage
docker compose exec server npm run test:coverage:all           # every tests coverage

```

### Client only

```bash
docker compose exec client npm run api:types
docker compose exec client npx tsc -b
docker compose exec client npm run lint
docker compose exec client npm run build   # (also type-checks)
```

## API testing with Bruno

The `bruno/` folder is a [Bruno](https://www.usebruno.com/) collection of the API requests.
Open `bruno/corelab` in Bruno and select the `baseUrl` environment, making sure it matches
your `SERVER_PORT`. The collection is not run in CI yet.

Every route except `auth/login`, `auth/logout` and `auth/refresh` requires an
authenticated user: log in first (see [Test accounts](#test-accounts-dev-stack-only)).

## Branches, CI/CD and releases

- Work on a feature branch and merge it into `preprod`.
- Tests run automatically on every push to `preprod` and `main`:
  server typecheck, unit and integration tests (in Docker Compose, with empty databases),
  and client lint, tests and build.
- To release, merge `preprod` into `main`, then tag the commit:

```bash
git checkout main && git pull
git tag v0.1.0            # format: vX.Y.Z
git push origin v0.1.0
```

The tag must be on `main`. It re-runs the tests, builds the production image
(`Dockerfile.prod`), publishes it to GitHub Packages and creates a GitHub release.

Running a released image (not developing)? See [DEPLOY.md](DEPLOY.md).

## Troubleshooting

**`bind source path does not exist: .../queries.sql`**
The file is git-ignored, so a fresh clone doesn't have it:

```bash
touch queries.sql
```

**Tables or users are missing, or changes to `init.sql` have no effect**
Init scripts run only when the database volume is created. Reset with

```bash
docker compose down -v
```

**`port is already allocated`**
Something else uses that port (often a local MySQL on 3306). Stop it, or change the port in `.env`.

**Red squiggles or missing modules in your editor**
Dependencies aren't installed on your machine yet. Run the `npm ci` command from the Dependencies section.
