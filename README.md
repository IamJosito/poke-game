# Poke Game

A Pokédex built with Angular where Pokémon are caught by winning minigames. Data from [PokeAPI](https://pokeapi.co).

## Requirements

Node 24 (see `frontend/.nvmrc`) and npm.

## Run everything

From the repository root, with Node 24 and JDK 21:

| Command | Description |
| --- | --- |
| `node scripts/dev.mjs` | Start the database, the API and the frontend; Ctrl+C stops them |
| `node scripts/dev.mjs start --docker` | The same with the PostgreSQL from Docker Compose (needs `.env`, see [Backend](#backend)) |
| `node scripts/dev.mjs test` | Run the frontend, backend and script checks |

By default the database is an embedded PostgreSQL, so Docker and `.env` are not needed. Frontend dependencies are installed if missing. Open http://localhost:4200/pokedex once it says it is ready.

## Getting started

The Angular app lives in `frontend/`:

```bash
cd frontend
npm ci
npm start
```

Open http://localhost:4200.

## Scripts

Run them in `frontend/`.

| Command | Description |
| --- | --- |
| `npm run format` | Format the code |
| `npm run test:ci` | Run tests once |
| `npm run check` | Format check, tests and build (same as CI) |

## Workflow

- `dev`: development and testing.
- `master`: published version. No direct pushes.

Create a `Task-N` branch from `dev`, commit as `Task-N: Description` and open a pull request to `dev`. To publish, open a pull request from `dev` to `master` and use a merge commit (no squash or rebase).

Pull requests from other contributors need the code owner's approval.

Tasks are listed in [docs/roadmap.md](docs/roadmap.md).

## Frontend deployment

The frontend is deployed on [Vercel](https://vercel.com) (project `poke-game`, root directory `frontend/`) from `master`: merging `dev` into `master` publishes it. Other branches are not deployed. Settings live in `frontend/vercel.json`.

Only the prerendered static site is published. Vercel forwards `/api` to the [backend on Render](#deployment).

## Claude Code

Project instructions live in `CLAUDE.md`. Commands: `/tarea Task-N`, `/pista`, `/revisar`.

## Backend

Kotlin and Ktor API in `backend/`, with a PostgreSQL schema for users, logins and captured Pokémon. Requires JDK 21, plus Docker unless you use `runLocal`.

With Docker:

```bash
cp .env.example .env   # then set POSTGRES_PASSWORD
docker compose up -d
cd backend
./gradlew run
```

Without Docker, `./gradlew runLocal` (in `backend/`) starts the API with an embedded PostgreSQL. Its data is kept in `backend/.local-db`; delete that folder to start over.

Check it at http://localhost:8080/health. Database migrations run on startup.

| Endpoint | Description |
| --- | --- |
| `GET /api/captures` | Captured Pokédex numbers |
| `PUT /api/captures/{id}` | Capture a Pokémon (201 the first time, 200 after, 400 if the id is missing or invalid) |

There is no login yet: every capture belongs to a single local player.

### Frontend and backend together

1. Start the API with one of the options above.
2. In `frontend/`, `npm start`. The dev server forwards `/api` to http://localhost:8080 (`frontend/proxy.conf.json`).
3. Open http://localhost:4200/pokedex and click a silhouette: it is revealed once the API has saved it.
4. Reload the page, or open http://localhost:8080/api/captures, to see it was stored.

This proxy only exists in the dev server. In production, Vercel forwards `/api` (`frontend/vercel.json`).

`./gradlew check` runs the tests and requires 80% coverage. Tests start their own temporary PostgreSQL, so they do not need Docker. Use `./gradlew test -PupdateSnapshots` to accept intentional snapshot changes.

### Deployment

The API is deployed to [Render](https://render.com) from `render.yaml` as a Docker web service (`backend/Dockerfile`). The PostgreSQL database is hosted on [Neon](https://neon.com).

First time only:

1. Create a Neon project in the Frankfurt region (`aws-eu-central-1`) and copy its direct connection string (connection pooling off).
2. In the Render dashboard, choose **New > Blueprint** and connect this repository with the `master` branch.
3. Fill in the variables Render asks for, then apply the Blueprint:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | The Neon connection string |
| `POSTGRES_USER` | The user in that string |
| `POSTGRES_PASSWORD` | The password in that string |

The API ignores the credentials inside `DATABASE_URL` and uses the other two variables. Never commit these values.

After that, every push to `master` that changes `backend/` is deployed once CI passes. CI also builds the image and checks `/health` against a temporary database.

On Render's free plan the service sleeps after 15 minutes without traffic, and the next request takes about a minute.

The deployed API has no login, so anyone who knows its URL can read and add captures.
