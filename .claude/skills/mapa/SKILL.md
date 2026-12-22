---
name: mapa
description: Mapa del repo poke-game (dónde está cada pantalla, store, servicio, ruta de la API y test). Úsalo antes de explorar o buscar dónde tocar algo.
---

# Mapa de poke-game

Foto a 2026-12-22 (Task-132). Si algo no coincide, manda el repo: comprueba con Grep y avisa para actualizar este mapa.

## Frontend (`frontend/src/app/`)

Rutas (`app.routes.ts`, todas diferidas): `''` Home · `login` (+ `login/forgot`) · `register` (pantallas completas sin menú, `Auth/AuthPage`, con `guestOnlyGuard`) · `pokedex` (+ `pokedex/:id`, detalle) · `minigames` (modo historia) · `arcade` · `idle` (+ `idle/farm`, `idle/mine`) · `training` (zona de entrenamiento, con `canLeaveGuard`) · `shop` · `workshop` (Taller) · `bag` (Mochila) · `battle` (combate Pokémon, `?mode=story|arcade`, con cuenta; entradas: tarjeta «Combate» del modo historia en `minigames` (`Battle/battle-entry`) y minijuego `battle` en `arcade`, ambas deshabilitadas sin equipo) · `box` (Caja, `Box/box-page.component.ts`; + `box/:copyId`, Datos, `Box/PokemonData/pokemon-data-page.ts`) · `card` (Tarjeta de entrenador, `Trainer/trainer-card-page.component.ts`; + `card/designs`, Diseños, `Trainer/card-designs-page.component.ts`) · `friends/:id/card` (Tarjeta de un amigo, en solo lectura, `Trainer/friend-card-page.component.ts`) · `friends/teams` (Equipos igualados, con cuenta; + `friends/teams/:teamId`, editor, `new` para uno nuevo, con `canLeaveGuard`) · `reputation` (solo con cuenta, `shared/Reputation/reputation-page.component.ts` y `reputation.guard.ts`) · `settings` · `admin` (con `admin.guard.ts`). `AuthStore.openLogin/openRegister/openForgot` navegan a esas rutas guardando la página de origen y `closeDialog` (Seguir sin cuenta) vuelve a ella.

| Carpeta | Qué hay |
| --- | --- |
| `Home/` | Inicio: saludo, Continuar aventura, tarjetas, progreso, última actividad, recompensas y compañero |
| `Battle/` | Pantalla de combate sobre el marco de juego `shared/GameFrame` (sin `scale`: la escena ocupa su hueco): cajas de PS (`hp-box`, con la fila de estados fija: 5 fichas y 3 en móvil, el resto «+N»), menú y ataques (`battle-menu`, bloque 2 × 2), equipo (`team-dialog`, hoja en móvil), paneles de resultado (`result-card`) y de stats (`stats-card`), evolución, selector de velocidad (`speed-selector`), cartel de habilidad (`ability-banner`), clima y terreno en escena con su indicador (`battle-field`), aviso de abandonar (`leave-dialog`; lo que no es una ruta pregunta con `PageLeaveService` de `shared/can-leave.guard.ts`) y las secuencias (`battle-director.ts`); `store/battle.store.ts`, `services/battle.service.ts`, `models/battle.model.ts` |
| `Pokedex/` | Pokédex, `PokemonDetail` (pantalla), `SpriteViewer`, `ReleaseCaptcha`, `pokedex-position.ts` (vuelta a la misma posición) |
| `Minigames/` | Encuentro salvaje (`wild-encounter.ts`, `wild-weights.ts`, `rarity.ts`, `species.json`) y los minijuegos `CircleCatch` (con `BallDialog`, `QuickShop` (tienda rápida sin Poké Balls), `balls`, `ball-inventory.service.ts`), `MemoryLights`, `ReflexCatch`; los tres minijuegos van sobre `shared/GameFrame` (escena `pg-com`/`pg-dia`/`pg-noc`, bloque con mensaje, etiquetas y acciones); el final de ronda de los tres en `RoundEnd` (sello, tarjeta de resultado sobre el bloque, huida y avance al siguiente); la pantalla de entrada del modo historia (`minigames.component`: Hierba alta, `Battle/battle-entry`, «Lo que llevas»); `FullBoxes` y `QuickShop` son hojas `pg-dlg`, `Hearts` (intentos de Memoria y Reflejos) y `minigame-fx.scss` (textos flotantes y efectos del toque) |
| `Arcade/` | Modo arcade: píldoras de la partida, lista de minijuegos (`arcade-games.ts`, con su dibujo en `GameArt`: escenas y sprites, también en el combate del modo historia), ranking por minijuego (`Ranking`, panel fijo de la lista, sin hoja aparte; `ArcadePills`: etiquetas de racha, siguiente premio y récord sobre la escena; el combate es un minijuego más que navega a `/battle?mode=arcade`) y diálogo «Partida terminada» (`GameOverDialog`) |
| `Training/` | Zona de entrenamiento: `training.component`, `pokemon-editor` (puntos, movimientos, naturaleza y habilidad con sus diálogos; lo comparte el editor de equipos igualados), `training-draft.ts` (borrador y coste), `box-picker` (elegir de la Caja); solo con cuenta; llamada en `services/training.service.ts` |
| `FriendTeams/` | Equipos igualados (3 Pokémon a nivel 50, hasta 8): lista (`friend-teams-page`), editor (`team-editor-page`, sobre `Training/pokemon-editor`), diálogo «Elegir Pokémon» entre los 151 (`species-picker`) y `team-draft.ts` (borrador, stats y nombre de los equipos, `teamNames`); `store/friend-team.store.ts`, `services/friend-team.service.ts`, `models/friend-team.model.ts` |
| `catalog/` | `pokedex-catalog.json` (nombres es/en, tipos, stats base, naturalezas, habilidades y movimientos con clase/potencia/precisión/PP/descripción, movimientos por nivel y habilidades de cada especie) y `pokedex-catalog.ts` (`loadCatalog`, `movesUpTo`); lo genera `scripts/pokedex-catalog.mjs` |
| `Idle/` | Modo recolección: `Farm/` (granja de bonguris) y `Mine/` (mina con picos y energía) |
| `Admin/` | Panel de administrador (`admin.routes.ts`): `Users`, `Sets`, `Prices`, `Resources`, `GivePokemon` (ruta `admin/give-pokemon`: dar un Pokémon con todos sus datos o añadirlo a un lote, que se abre en su propio diálogo), `History`, `ConfirmPassword`; en `Sets`, el TESTER ve `tester-sets` (una tarjeta por lote con `shared/UsesRing` y «Aplicar a mi cuenta») |
| `Box/` | Caja Pokémon con el equipo y la pantalla Datos (`PokemonData`, nombres de `catalog/`; `box-position.ts` recuerda la caja; `menu-place.ts` coloca el menú junto al Pokémon); reglas del equipo de invitado en `services/guest-team.ts` y sus llamadas en `services/team.service.ts`; aviso de cajas llenas en `Minigames/FullBoxes` |
| `Shop/` | Tienda, carrito (`cart.store.ts`), catálogo (`shop-catalog.ts`, `ball-prices.json`, `ball-effects.json`), `PickaxeShelf`, `EffectShelf` (pestaña Efectos), `effect-catalog.ts`, `MusicShelf` (pestaña Música: reproductor y paquetes de sonido) |
| `Workshop/` | Taller: mesa de crafteo (`crafting-table.ts`), recetas y materiales (`workshop-catalog.json`, `workshop-items.ts`); libro (`RecipeBook`), selector de móvil (`MaterialPicker`, `WorkshopSheet`); pestaña Lanzamientos (`ThrowShelf`, efecto de lanzamiento por tipo de ball; estado en `store/effect.store.ts`); imágenes en `public/assets/items/` |
| `Mochila/` | Inventario del jugador: pestañas, descripción, usar y tirar |
| `Trainer/` | Pantallas Tarjeta (el diseño elegido, solo, en un marco igual para los siete) y Diseños (`DesignSwatch`), `TrainerCard/card-face` (elige el diseño; la usan la Tarjeta propia y la de un amigo, con `readOnly`), `TrainerCard` (solo la vista previa de la Tienda; + `DesignSelect`, `designs`), `CharacterPicker`, `catalog/` (`card-styles.json`, `themes.json`, `sound-styles.json`, `trainer-sprites.json`) |
| `Settings/` | Ajustes, `Account`, `Theme`, `SoundStyle` (paquete de música y sonidos); en Reconocimientos van el código, el autor, la versión y las notas del parche (`project-links.ts`) |
| `Auth/` | `AuthPage` (pantalla de acceso), `guest-only.guard.ts`, `Login`, `Register`, `CodeStep` (seis casillas propias), `ForgotPassword`, `PasswordRules`, validadores |
| `PatchNotes/` | Notas del parche (`releases.ts`) |
| `shared/BattleAnimations/` | Animaciones de combate: `battle-animations.service.ts` (`playMove`, `playStatus`, `hit`, `statArrows`; efectos de habilidad en `ability-effects.ts`), motor `scene.ts`, versiones del diseño `design-anims.ts` y código copiado de Showdown en `showdown/` (no editar a mano); imágenes en `public/assets/battle/fx/` |
| `shared/` | Componentes comunes: `Feedback` (hit-stop, temblor, destello, chispas, vibración y textos flotantes), `UsesRing` (anillo de usos de un lote), `GameFrame` (marco de juego: cabecera, escena, mensaje y acciones con medidas fijas; lo usan el combate y los tres minijuegos, que meten el final de ronda en `frameOverlay`), `ConfirmDialog`, `SetModal`, `MoveModal`, `NatureModal` (reutilizables, sin lógica de entrenamiento), `can-leave.guard.ts`, `Screen` (marco: cabecera, título con Volver, barra de 5 pestañas en móvil y atajos del grupo), `Sidebar` (menú de escritorio de 208 px), `MoreSheet` (hoja «Más» de móvil), `Navigation/nav-items.ts` (grupos, pestañas y `tabOf`), `PgIcon` (iconos de línea del estilo nuevo), `Wallet`, `Reputation` (barra de la cabecera, que enlaza a `/reputation`, la pantalla del pase y, en `ReputationDialog/`, «Recompensa reclamada» y el aviso de cajas llenas), `Toast`, `Notices`, `Friends` (`friends-button`, botón de la cabecera con badge, y `friends-panel`, panel de amigos y solicitudes con el menú de cada amigo, colocado por `friend-menu-place.ts`), `Tooltip`, `TypeLabel`, `PokeBall`, `SegmentedControl`, `QuantityStepper`, `SearchSelect`, `SelectMenu` (desplegable corto sin escribir), `ThrowPreview` (vista previa de un lanzamiento), `EmptyState`, `TranslatePipe`, `AmountPipe` (cantidades con los miles separados según el idioma), `LoadingScreen`...; `phone-screen.ts`, `reduced-motion.ts`, `page-zoom.ts` (pantallas grandes: `styles.scss` amplía toda la página con `--zoom` desde 1408 × 880; en los estilos se usa `var(--svh)`/`var(--vw)` en vez de `100svh`/`100vw`, `--page` es el ancho máximo y `--tall` el alto que sobra; las coordenadas del ratón y de `getBoundingClientRect` pasan por `pagePoint`/`pageRect`) |
| `store/` | Signal stores: `auth`, `capture`, `pokemon`, `wallet`, `reputation`, `reputation-rewards`, `inventory`, `trainer`, `arcade`, `loading`, `workshop`, `admin`, `farm`, `mine`, `notice` (abre el SSE), `friend` (amigos, en línea y solicitudes; se recarga con el evento `friends` del SSE), `friend-team` (equipos igualados), `price`, `motion` |
| `services/` | HTTP y navegador: `auth`, `account`, `capture`, `wallet`, `reputation`, `inventory`, `workshop`, `trainer`, `arcade`, `pokemon`, `pokemon-detail`, `admin`, `farm`, `mine`, `notice`, `friend`, `friend-team`, `price`, `item-description`, `guest-progress`/`guest-box` (progreso sin cuenta), `image-cache`, `image-preloader`, `session-storage`, `language`, `request-queue` |
| `theme/` | Temas: `theme.service.ts` pone `data-theme`; los colores de cada tema están en `src/_pokegame.scss` |
| `models/` · `transformer/` | Tipos y conversión de respuestas de PokeAPI |
| `i18n/` | `es.json`, `en.json` (+ `startup.*`) |
| `sound/` | Música y efectos grabados con Web Audio (`sound.service.ts`: paquete activo, muestras de la tienda), nombres (`sound-effects.ts`, `music.ts`) y duración de cada bucle (`loops.json`); audio y cintas en `public/assets/sound/<paquete>/` |
| `interceptors/` | `auth.interceptor.ts` |
| `testing/` | Datos falsos para tests |

## Backend (`backend/src/main/kotlin/dev/pokegame/`)

`Application.kt` monta todo. Cada dominio: `*Routes.kt` (HTTP) + `*Repository.kt` (Exposed).

| Paquete | Rutas |
| --- | --- |
| `auth/` | `/api/auth/{register, register/verify, register/resend, login, logout, me}`, `/api/auth/password/{forgot, resend, verify, reset, change}`, `/api/auth/email/{change, verify-current, new, verify-new, resend}` |
| `battle/` | `/api/battles` (+ `{id}/turn`, `current?mode=` para seguir tras recargar, `DELETE {id}` para abandonar; `BattleRoutes`, `BattleRepository`, `BattleRivals`; `runWins` = serie arcade de victorias seguidas) y motor de combate puro (`BattleEngine`: `start`, `playTurn`, `replace`; reglas en `MoveRules`, `StatusRules`, `Damage`, `TypeChart`; habilidades en `Abilities.kt` y `AbilityEffects.kt`, flags de movimientos en `MoveFlags.kt` y `resources/pokedex/move-flags.json`; `BattleAi`, `BattleRewards`, `BattleConfig`); combates entre dos personas, aún sin rutas: `BattleEngine.playVersus` y `forfeit`, y en `Versus.kt` las reglas (`versusRules`), quién tiene que elegir (`awaiting`), la acción al azar y la vista de cada jugador (`viewFor`). Movimientos deshabilitados en `resources/pokedex/disabled-moves.json` |
| `captures/` | `/api/captures` (+ `copies`, `copies/{copyId}`, `import`, `copies/sort`, `copies/{copyId}/position`, `copies/{copyId}/protected`, `copies/move`, `copies/release`, `copies/{copyId}/nickname`, `copies/{copyId}/training`, `team`, `encounter/{encounterId}`, acepta `ball`), `/api/encounters`; generación de salvajes en `WildGenerator.kt` |
| `wallet/` | `/api/wallet` (+ `import`), `/api/guest-wallet/{captures, arcade}`; recompensas en `Rewards.kt`, `RewardConfig.kt`, `BerryConfig.kt` |
| `shop/` | `/api/inventory/{throws, berries, rescue, discard}`, `/api/shop/checkout` (también efectos de lanzamiento, `kind:"effect"`), `/api/shop/effects`, `/api/guest-wallet/{inventory, berries, throws, rescue, checkout, discard}`; `CosmeticCatalog.kt`, `BallEffects.kt` (38 efectos por nivel; espejo de `frontend/src/app/Shop/ball-effects.json`) |
| `reputation/` | `/api/reputation`, `/api/reputation/streak/reset`, `/api/reputation/rewards` (+ `{level}/claim`; tabla configurable en `resources/reputation/rewards.json`) (la reputación sube con las capturas de Historia y Arcade) |
| `arcade/` | `/api/arcade/{games, captures (acepta `ball`), escapes, finish, ranking?game=}` (juego `battle`: ranking por mejor serie `bestStreak`, que se guarda sola al perder o huir) |
| `users/` | Entrenador (`TrainerRoutes.kt`) y usuarios |
| `workshop/` | `/api/workshop` (+ `craft`, `recipes/{ballId}/unlock`, `throws` GET/PUT: efecto de lanzamiento por Poké Ball) |
| `effects/` | `/api/effects` (efectos ya vistos) |
| `idle/` | `/api/idle/farm` (+ `workers`, `trees/{slot}/collect`, `collect`), `/api/idle/mine` (+ `expedition`, `expedition/hits`, `pickaxe`, `pickaxes/{pickaxe}/buy`) |
| `admin/` | `/api/admin` (+ `users`, `users/{id}/{money,items,pokemon,batch,reset,role}`, `history`, `confirm`, `me/...`), `/api/admin/sets`, `/api/admin/starting-batch`, `/api/tester/sets`, `/api/set-icons/{id}` |
| `prices/` | `/api/prices`, `/api/admin/prices` |
| `notices/` | `/api/notices` (+ `stream`, `read`); `NoticeHub` guarda los SSE abiertos y quién está en línea (15 s de margen); eventos `notice`, `prices` y `friends` |
| `friends/` | `/api/friends` (+ `inbox`, `requests`, `requests/{id}/{accept, reject}`, `DELETE {id}`, `{id}/card`), `/api/friends/teams` (+ `{id}` PUT y DELETE; equipos igualados, `FriendTeamRoutes` y `FriendTeamRepository`); `FriendPresence.kt` avisa a los amigos al conectarse o desconectarse |
| `pokedex/` | `Pokedex.kt` (datos de especies del backend) |
| `sessions/` | Sesiones y `Authentication.kt` |
| `email/` | Brevo, plantillas y envío de códigos |
| `health/`, `keepalive/`, `config/`, `database/` | Salud, mantener Render despierto, config y conexión |

Migraciones: `backend/src/main/resources/db/migration/` (la última es `V41__add_friend_teams.sql`). Tests: `backend/src/test/kotlin/dev/pokegame/<paquete>/`, helpers en `support/`.

## Otros

- `scripts/dev.mjs`: `npm start` en la raíz arranca todo.
- `.github/workflows/ci.yml`: CI (frontend check, backend check, docker); en las PRs, el job `changes` decide cuáles se ejecutan.
- `docs/roadmap.md`: tareas. `CHANGELOG.md`: versiones.
