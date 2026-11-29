# Running the released image

## Image

The exact image name for each version is in that version's GitHub release notes.
It follows the pattern `ghcr.io/<owner>/<repo>:<version>`.
For production, pin a version tag rather than `latest`, so you know what's deployed.
The package is private by default: `docker login ghcr.io` with a token that has
`read:packages` (and is authorized for the organization's SSO).

## Requires

- MySQL 9.7.2, with the schema from `init.sql` applied (do NOT apply seed.sql)
- MongoDB 9.0.4, with the app user and database created (what mongo-db-init.js does)

## Environment variables

| Variable                                                 | Purpose                          | Default         |
| -------------------------------------------------------- | -------------------------------- | --------------- |
| JWT_SECRET                                               | signs access tokens, keep secret | none (required) |
| MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD   | MySQL connection                 | none (required) |
| MONGO_HOST, MONGO_USER, MONGO_PASSWORD, MONGO_DB_LESSONS | MongoDB connection               | none (required) |
| PORT                                                     | port inside the container        | 3000            |
| HOST                                                     | listen address                   | 0.0.0.0         |

## Run

docker run -d -p 3000:3000 --env-file .env <image>

## Notes

- The client is served by the same container, on the same port.
- API docs are served at /api/docs, with no login.
