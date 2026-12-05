# Poke Game

A Pokédex built with Angular where Pokémon are caught by winning minigames. Data from [PokeAPI](https://pokeapi.co).

## Requirements

Node 24 (see `.nvmrc`) and npm.

## Getting started

```bash
npm ci
npm start
```

Open http://localhost:4200.

## Scripts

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

## Claude Code

Project instructions live in `CLAUDE.md`. Commands: `/tarea Task-N`, `/pista`, `/revisar`.

## Backend

Kotlin and Ktor API in `backend/`, with a PostgreSQL schema for users, logins and captured Pokémon. Requires JDK 21 and Docker.

```bash
cp .env.example .env   # then set POSTGRES_PASSWORD
docker compose up -d
cd backend
./gradlew run
```

Check it at http://localhost:8080/health. Database migrations run on startup.

`./gradlew check` runs the tests and requires 80% coverage. Tests start their own temporary PostgreSQL, so they do not need Docker. Use `./gradlew test -PupdateSnapshots` to accept intentional snapshot changes.
