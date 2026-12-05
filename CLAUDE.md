# Poke Game

Pokédex en Angular que consume https://pokeapi.co. Los Pokémon se consiguen superando minijuegos.

## Cómo ayudarme

- Programo yo. Explica, da pistas y revisa; no edites código salvo que te lo pida y si lo editas dame los detalles de que has editado y en que archivos.
- Responde en español. Código, commits y PRs en inglés.
- Antes de proponer una solución, mira cómo está hecho en el repo.
- No hagas commit, push ni añadas dependencias sin que lo pida.
- A la hora de crear los tests tener en cuenta que se deben de crear con una snapshot y tener mas de un 80% de coverage en caso de ser mucho lio.

## Comandos

- `npm ci`: instalar
- `npm start`: servidor en http://localhost:4200
- `npm run format`: formatear
- `npm run test:ci`: tests una vez
- `npm run check`: formato, tests y build (lo mismo que CI)

## Stack

Angular 21 (standalone, signals, SSR con prerender), `@ngrx/signals`, PrimeNG 21, Tailwind 3, Vitest.

## Convenciones

- Rama `Task-N`, commit `Task-N: Description`, PR a `master`.
- Tests `*.spec.ts` junto al archivo. Sin llamadas reales a la API en tests.
- Con SSR, `localStorage` y `window` no existen en el servidor: úsalos solo en el navegador.
- Repo público: nunca subas tokens, claves ni `.env`.
- No leas `package-lock.json`, `dist/` ni `node_modules/`.

## Producto

Plan y tareas pendientes en `docs/roadmap.md`.
