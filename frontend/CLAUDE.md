# Frontend (Angular)

Angular 21 standalone con signals y SSR con prerender, `@ngrx/signals`, PrimeNG 21 (carga diferida con las páginas que lo usan), Tailwind 3, Vitest, Prettier (100 columnas, comillas simples).

## Comandos (en `frontend/`)

- `npm ci`: instalar · `npm start`: http://localhost:4200 (proxy `/api` a la API local)
- `npm run format`: formatear (hazlo siempre al terminar)
- `npm run build`: compilar (la comprobación de Claude Code antes de la PR)
- `npm run test:ci`: tests una vez con cobertura mínima del 80%
- `npm run check`: formato, tests y build (lo mismo que CI)

## Convenciones

- Cada pantalla en su carpeta con mayúscula (`Pokedex/`, `Shop/`...), componentes compartidos en `shared/`, estado en `store/` (signal stores), llamadas HTTP en `services/`, tipos en `models/`.
- Tests (los escribe y ejecuta Muse, no Claude Code): `*.spec.ts` junto al archivo, con `toMatchSnapshot()`. Datos de prueba en `src/app/testing/`. Sin llamadas reales a la API ni a PokeAPI.
- Textos de la interfaz en `i18n/es.json` y `i18n/en.json` (los dos), usados con `TranslatePipe`.
- Colores y estilos: tema de `theme/` y la guía de estilos; no metas colores sueltos.
- Con SSR, `localStorage` y `window` no existen en el servidor: úsalos solo en el navegador.
- Respeta `shared/reduced-motion.ts` en animaciones.
- Bundle inicial por debajo de 500 kB: lo nuevo y pesado, en rutas o componentes diferidos.
