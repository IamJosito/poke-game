---
name: mapa
description: Mapa del repo poke-game (dónde está cada pantalla, store, servicio, ruta de la API y test). Úsalo antes de explorar o buscar dónde tocar algo.
---

# Mapa de poke-game

Foto a 2026-12-09 (Task-51). Si algo no coincide, manda el repo: comprueba con Grep y avisa para actualizar este mapa.

## Frontend (`frontend/src/app/`)

Rutas (`app.routes.ts`, todas diferidas): `''` Home · `pokedex` · `minigames` (modo historia) · `arcade` · `shop` · `workshop` (Taller) · `bag` (Mochila) · `settings`. Login/registro son un diálogo (`Auth/AuthDialog`), no rutas.

| Carpeta | Qué hay |
| --- | --- |
| `Home/` | Menú principal y sus dibujos (`menu-artwork.ts`) |
| `Pokedex/` | Pokédex, `PokemonDetail`, `SpriteViewer`, `ReleaseCaptcha`, `PokedexEntry` |
| `Minigames/` | Encuentro salvaje (`wild-encounter.ts`, `wild-weights.ts`, `rarity.ts`, `species.json`) y los minijuegos `CircleCatch` (con `BallDialog`, `balls`, `ball-inventory.service.ts`), `MemoryLights`, `ReflexCatch` |
| `Arcade/` | Modo arcade y ranking |
| `Box/` | Caja Pokémon y `TrashBin` |
| `Shop/` | Tienda, carrito (`cart.store.ts`), catálogo (`shop-catalog.ts`, `ball-prices.json`) |
| `Workshop/` | Taller: mesa de crafteo (`crafting-table.ts`), recetas y materiales (`workshop-catalog.json`, `workshop-items.ts`); libro (`RecipeBook`), selector de móvil (`MaterialPicker`, `WorkshopSheet`); imágenes en `public/assets/items/` |
| `Mochila/` | Inventario del jugador: pestañas, descripción, usar y tirar |
| `Trainer/` | `TrainerCard` (+ `DesignSelect`, `designs`), `CharacterPicker`, `catalog/` (`card-styles.json`, `themes.json`, `trainer-sprites.json`) |
| `Settings/` | Ajustes, `Account`, `Theme` |
| `Auth/` | `AuthDialog`, `Login`, `Register`, `CodeStep`, `ForgotPassword`, `PasswordRules`, validadores |
| `PatchNotes/` | Notas del parche (`releases.ts`) |
| `shared/` | Componentes comunes: `Card`, `ConfirmDialog`, `Screen`, `Sidebar`, `NavDrawer`, `Wallet`, `Tooltip`, `TypeLabel`, `PokeBall`, `TranslatePipe`, `LoadingScreen`... |
| `store/` | Signal stores: `auth`, `capture`, `pokemon`, `wallet`, `inventory`, `trainer`, `arcade`, `loading`, `workshop` |
| `services/` | HTTP y navegador: `auth`, `account`, `capture`, `wallet`, `inventory`, `workshop`, `trainer`, `arcade`, `pokemon`, `pokemon-detail`, `guest-progress`/`guest-box` (progreso sin cuenta), `image-cache`, `language`, `request-queue` |
| `theme/` | Temas (`preset.ts`, `theme.service.ts`, `with-theme.ts`, `prime-ng.ts`) |
| `models/` · `transformer/` | Tipos y conversión de respuestas de PokeAPI |
| `i18n/` | `es.json`, `en.json` (+ `startup.*`) |
| `sound/` | Sintetizador Web Audio: efectos y música |
| `interceptors/` | `auth.interceptor.ts` |
| `testing/` | Datos falsos para tests |

## Backend (`backend/src/main/kotlin/dev/pokegame/`)

`Application.kt` monta todo. Cada dominio: `*Routes.kt` (HTTP) + `*Repository.kt` (Exposed).

| Paquete | Rutas |
| --- | --- |
| `auth/` | `/api/auth/{register, register/verify, register/resend, login, logout, me}`, `/api/auth/password/{forgot, resend, verify, reset, change}`, `/api/auth/email/{change, verify-current, new, verify-new, resend}` |
| `captures/` | `/api/captures` (+ `copies`, `import`, `copies/sort`, `copies/{copyId}/position`, `copies/move`, `copies/release`) |
| `wallet/` | `/api/wallet` (+ `import`), `/api/guest-wallet/{captures, arcade}`; recompensas en `Rewards.kt`, `RewardConfig.kt`, `BerryConfig.kt` |
| `shop/` | `/api/inventory/{throws, berries, rescue, discard}`, `/api/shop/checkout`, `/api/guest-wallet/{inventory, berries, throws, rescue, checkout, discard}`; `CosmeticCatalog.kt` |
| `arcade/` | `/api/arcade/{captures, escapes, finish, ranking}` |
| `users/` | Entrenador (`TrainerRoutes.kt`) y usuarios |
| `workshop/` | `/api/workshop` (+ `craft`, `recipes/{ballId}/unlock`) |
| `effects/` | `/api/effects` (efectos ya vistos) |
| `sessions/` | Sesiones y `Authentication.kt` |
| `email/` | Brevo, plantillas y envío de códigos |
| `health/`, `keepalive/`, `config/`, `database/` | Salud, mantener Render despierto, config y conexión |

Migraciones: `backend/src/main/resources/db/migration/` (la última era `V17__add_user_theme.sql`). Tests: `backend/src/test/kotlin/dev/pokegame/<paquete>/`, helpers en `support/`.

## Otros

- `scripts/dev.mjs`: `npm start` en la raíz arranca todo.
- `.github/workflows/ci.yml`: CI (frontend check, backend check, docker).
- `docs/roadmap.md`: tareas. `CHANGELOG.md`: versiones.
