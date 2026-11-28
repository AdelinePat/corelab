LMS project

## Tech Stack

| Layer            | Technology                                |
| ---------------- | ----------------------------------------- |
| Containerization | Docker & Docker Compose (Client & Server) |
| Server & client  | NodeJS 24.22.0                            |
| Database SQL     | MySQL 9.7.2                               |
| Database NoSQL   | MongoDB 9.0.4                             |

## Prerequisites

- Docker installed and running

## Quick Start

### Create your .env file

```bash
cp .env.template .env
```

Replace the variable value with yours

### Start all services

```bash
docker compose up
```

### Start a specific service

```bash
docker compose up server
```

### Stop all services

```bash
docker compose down
```

### Stop everything and delete volumes

```bash
docker compose down -v
```

## Design notes

- Passwords: argon2 (slow on purpose). Refresh tokens: SHA-256 (random, so no need).
- Auth: short-lived JWT access token (in memory) + refresh token (httpOnly cookie, stored hashed in MySQL).
- No ODM for MongoDB: official driver + validation in code.

## Setup info

Client and server share the same dockerfile, they get their own package.json and package-lock.json from the context provided by docker-compose.yml

Every port is set through environment variables, make sure to create your own using `.env.template`
`init.sql` and `mongo-db-init.js` run only once at the first container startup. To refresh everything you need to do `docker compose down -v` to delete volumes

`docker-compose.yml` defines the services. `docker-compose.override.yml` adds dev-only
things (published ports, source bind mounts, queries.sql) and is loaded automatically
by `docker compose up`. CI uses only `docker-compose.yml`.

`docker-compose.override.yml` adds dev-only things (published ports, source bind
mounts, seed.sql, queries.sql) ...

Install dependencies

```bash
docker compose run --rm --no-deps <service> npm ci
```

### Install a new dependency

#### Prod dependency

Packages with compiled code (like argon2) must be built for the container’s OS, not yours.

```bash
docker compose run --rm <service name> npm install <dependency name>
```

#### Dev dependency

```bash
docker compose exec <service> npm install --save-dev <dependency name>
```

### Run tests

run tests on every save

```bash
docker compose exec server npm run test:watch
```

run tests once

```bash
docker compose exec server npm run test
```

run a test file

```bash
docker compose exec <service> npm test -- --run src/path/to/test
```

run unit test coverage

```bash
docker compose exec <service> npm test:coverage
```

run integration test coverage

```bash
docker compose exec <service> npm test:integration:coverage
```

run all tests coverage
run unit test coverage

```bash
docker compose exec <service> npm test:coverage:all
```

## Generate HTML schema from html parser

```bash
docker compose exec server npx ts-to-zod src/html/html-parser-types.ts src/lessons/lesson-content-schema.zod.ts
```

## How to test SQL queries

Create an empty `queries.sql` at the project root **before the first `docker compose up`** (it is git-ignored, so a fresh clone doesn't have it):

```bash
touch queries.sql
```

### Open an interactive MySQL shell inside the container:

```bash
docker compose exec sql-db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'
```

### Run the content of `queries.sql`:

```bash
docker compose exec sql-db sh -c 'mysql -t -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" < /queries.sql'
```
