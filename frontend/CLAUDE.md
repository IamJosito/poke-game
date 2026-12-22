# Frontend (Angular)

Angular 21 standalone con signals y SSR con prerender, `@ngrx/signals`, componentes propios con las clases `pg-*` (PrimeNG sigue instalado, sin usar), Tailwind 3, Vitest, Prettier (100 columnas, comillas simples).

## Comandos (en `frontend/`)

- `npm ci`: instalar · `npm start`: http://localhost:4200 (proxy `/api` a la API local)
- `npm run format`: formatear
- `npm run test:some -- --include=src/app/Shop`: solo los tests de una carpeta o spec, sin cobertura (lo normal mientras trabajas)
- `npm run test:ci`: todos los tests una vez con cobertura mínima del 80%
- `npm run check`: formato, tests y build (lo mismo que CI)

## Convenciones

- Cada pantalla en su carpeta con mayúscula (`Pokedex/`, `Shop/`...), componentes compartidos en `shared/`, estado en `store/` (signal stores), llamadas HTTP en `services/`, tipos en `models/`.
- Tests `*.spec.ts` junto al archivo, con `toMatchSnapshot()`. Datos de prueba en `src/app/testing/`. Sin llamadas reales a la API ni a PokeAPI. Si un snapshot cambia, comprueba que el cambio es el esperado antes de regenerarlo; nunca lo regeneres para tapar un fallo.
- Textos de la interfaz en `i18n/es.json` y `i18n/en.json` (los dos), usados con `TranslatePipe`.
- Colores y estilos: tema de `theme/` y la guía de estilos; no metas colores sueltos.
- Con SSR, `localStorage` y `window` no existen en el servidor: úsalos solo en el navegador.
- Diálogos, tarjetas, botones y selectores: usa los de `shared/` (`ConfirmDialog`, `SetModal`, `SegmentedControl`, `QuantityStepper`...) antes de crear uno nuevo.
- Pantallas nuevas pensadas también para móvil (diseño a 390 × 844). Si la lógica cambia en móvil, usa `PHONE_SCREEN` de `shared/phone-screen.ts`.
- Respeta `shared/reduced-motion.ts` en animaciones.
- Bundle inicial por debajo de 500 kB: lo nuevo y pesado, en rutas o componentes diferidos.
