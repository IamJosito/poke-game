# Poke Game

Pokédex en Angular que consume https://pokeapi.co. Los Pokémon se consiguen superando minijuegos.

## Cómo ayudarme

- Responde en español. Código, commits y PRs en inglés.
- Antes de proponer una solución, mira cómo está hecho en el repo.
- Cada tarea pedida en un chat nuevo que cambie archivos termina en una PR, sin que lo pida:
  1. Antes de editar, crea la rama `Task-N` (el siguiente número libre) desde `origin/dev`. Si la carpeta tiene cambios sin commit de otra tarea, trabaja en un worktree aparte.
  2. Al terminar, ejecuta las comprobaciones. Si fallan, no subas nada y avísame.
  3. Haz commit solo de los archivos de la tarea, push y abre la PR a `dev` siguiendo la plantilla. Si `gh` no está disponible, ábrela desde el navegador.
  4. Los cambios posteriores del mismo chat van a la misma rama y PR. Nunca hagas el merge.
- Fuera de ese flujo, no hagas commit ni push sin que lo pida. No añadas dependencias sin que lo pida.
- A la hora de crear los tests tener en cuenta que se deben de crear con una snapshot y tener mas de un 80% de coverage en caso de ser mucho lio.

## Comandos

Frontend (en `frontend/`):

- `npm ci`: instalar
- `npm start`: servidor en http://localhost:4200
- `npm run format`: formatear
- `npm run test:ci`: tests una vez, con cobertura mínima del 80%
- `npm run check`: formato, tests con cobertura y build (lo mismo que CI)

Backend:

- `docker compose up -d` (en la raíz, requiere `.env`): Postgres local
- En `backend/`, `./gradlew run`: API en http://localhost:8080
- En `backend/`, `./gradlew runLocal`: API con PostgreSQL embebido (sin Docker), datos en `backend/.local-db`
- En `backend/`, `./gradlew check`: tests y cobertura mínima del 80% (no necesita Docker)
- En `backend/`, `./gradlew test -PupdateSnapshots`: actualizar snapshots

## Stack

Frontend en `frontend/`: Angular 21 (standalone, signals, SSR con prerender), `@ngrx/signals`, PrimeNG 21, Tailwind 3, Vitest.

Backend en `backend/`: Kotlin, Ktor, Exposed, Flyway y PostgreSQL. Cada cambio de esquema va en una migración nueva en `backend/src/main/resources/db/migration`.

## Convenciones

- Rama `Task-N` creada desde `dev`, commit `Task-N: Description`, PR a `dev`.
- `master` es lo publicado: sin push directo, solo recibe PRs desde `dev`, con merge commit (sin squash ni rebase).
- La versión de la app (SemVer) está en `frontend/package.json`: se sube solo al preparar una publicación, anotándola en `CHANGELOG.md` y en las notas del parche (`PatchNotes/releases.ts`) (ver "Versioning" en el README).
- Tests `*.spec.ts` junto al archivo. Sin llamadas reales a la API en tests.
- Con SSR, `localStorage` y `window` no existen en el servidor: úsalos solo en el navegador.
- Repo público: nunca subas tokens, claves ni `.env`.
- No leas `package-lock.json`, `dist/` ni `node_modules/`.

## Producto

Plan y tareas pendientes en `docs/roadmap.md`.
