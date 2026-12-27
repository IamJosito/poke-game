# Development

[← Back to the README](../README.md)

## Requirements

- Node 24 (see `frontend/.nvmrc`) and npm
- JDK 21
- Docker, only if you prefer its PostgreSQL to the embedded one

## Run everything

From the repository root:

| Command                | Description                                                     |
| ---------------------- | --------------------------------------------------------------- |
| `npm start`            | Start the database, the API and the frontend; Ctrl+C stops them |
| `npm run start:docker` | The same with the PostgreSQL of Docker Compose (needs `.env`)   |
| `npm test`             | Run the frontend, backend and script checks                     |

The app is at http://localhost:4200 and the API at http://localhost:8080. The dev server forwards `/api` to the API (`frontend/proxy.conf.json`).

To sign up locally no email is sent: the code is written to the API log.

## Frontend

In `frontend/`:

| Command                                       | Description                                |
| --------------------------------------------- | ------------------------------------------ |
| `npm ci`                                      | Install the dependencies                   |
| `npm start`                                   | Start only the app                         |
| `npm run format`                              | Format the code                            |
| `npm run test:some -- --include=src/app/Shop` | Run the tests of one folder or file        |
| `npm run test:ci`                             | Run every test once, with coverage         |
| `npm run check`                               | Format check, tests and build (same as CI) |

## Backend

In `backend/`:

| Command                                        | Description                                 |
| ---------------------------------------------- | ------------------------------------------- |
| `./gradlew runLocal`                           | Start the API with an embedded PostgreSQL   |
| `./gradlew run`                                | Start the API with the PostgreSQL of Docker |
| `./gradlew test --tests "dev.pokegame.shop.*"` | Run the tests of one package                |
| `./gradlew check`                              | Run every test and check the coverage       |

The embedded database is kept in `backend/.local-db`; delete that folder to start over. Migrations run on startup. The tests use their own embedded PostgreSQL, so they do not need Docker.

With Docker, copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` and add an `EMAIL_HASH_KEY` with a random value of at least 32 characters. Then start the database with `docker compose up -d`. Never commit `.env`.

Both parts require 80% test coverage.

## Workflow

| Branch   | Use                                                             |
| -------- | --------------------------------------------------------------- |
| `master` | The published version, only updated by pull requests from `dev` |
| `dev`    | Development and testing                                         |
| `Task-N` | One task, created from `dev`                                    |

1. Create a `Task-N` branch from `dev`. `N` is the number its pull request will have: the last one used on GitHub by a pull request or an issue, plus one.
2. Commit as `Task-N: Description` and open a pull request to `dev`.
3. To publish, open a pull request from `dev` to `master` and use a merge commit (no squash or rebase).

In a pull request, CI only runs the jobs of the parts it changes; the rest show as skipped, which counts as passed. Some tests read files of the other part: if you add one that does, add the file to the `changes` job in `.github/workflows/ci.yml`. After merging to `dev` or `master`, everything runs.

Pull requests from other contributors need the code owner's approval.

## Versioning

The app follows [Semantic Versioning](https://semver.org): new features raise `MINOR`, only fixes raise `PATCH`, and `MAJOR` is kept for changes that remake the game or break saved data.

To release a version, in the pull request that prepares it:

1. In `frontend/`, run `npm version minor --no-git-tag-version` (or `patch`, `major`).
2. Describe it in [CHANGELOG.md](../CHANGELOG.md).
3. Add it to the patch notes the players see: an entry in `frontend/src/app/PatchNotes/releases.ts` with its texts in `i18n/`.
