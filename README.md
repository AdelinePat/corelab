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
Start everything services
```bash
docker compose up
```
Start a specific service
```bash
docker compose up server
```

Stop every services
```bash
docker compose down
```
Stop everything and delete volumes
```bash
docker compose down -v
```
## Setup info
Client and server share the same dockerfile, they get their own package.json and package-lock.json from the context provided by docker-compose.yml
Every port are set through environment variables, make sure to create your own using `.env.template`