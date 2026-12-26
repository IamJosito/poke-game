# Poke Game

A Pokédex built with Angular where Pokémon are caught by winning minigames. Data from [PokeAPI](https://pokeapi.co).

## Requirements

Node 24 (see `frontend/.nvmrc`) and npm.

## Run everything

From the repository root, with Node 24 and JDK 21:

| Command                | Description                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `npm start`            | Start the database, the API and the frontend; Ctrl+C stops them                          |
| `npm run start:docker` | The same with the PostgreSQL from Docker Compose (needs `.env`, see [Backend](#backend)) |
| `npm test`             | Run the frontend, backend and script checks                                              |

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

| Command           | Description                                |
| ----------------- | ------------------------------------------ |
| `npm run format`  | Format the code                            |
| `npm run test:ci` | Run tests once                             |
| `npm run check`   | Format check, tests and build (same as CI) |

## Workflow

- `dev`: development and testing.
- `master`: published version. No direct pushes.

Create a `Task-N` branch from `dev`, commit as `Task-N: Description` and open a pull request to `dev`. `N` is the number of that pull request: the last one used on GitHub by a pull request or an issue, plus one (up to pull request 151 they were numbered apart). To publish, open a pull request from `dev` to `master` and use a merge commit (no squash or rebase).

In a pull request, CI only runs the jobs of the parts it changes (`frontend/`, `backend/`); the rest show as skipped, which counts as passed. Some tests read files from the other part: if you add one that does, add the file to the `changes` job in `.github/workflows/ci.yml`. After merging to `dev` or `master`, everything runs.

Pull requests from other contributors need the code owner's approval.

Tasks are listed in [docs/roadmap.md](docs/roadmap.md).

## Versioning

The app follows [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`. A release with new features raises `MINOR`, one with only fixes raises `PATCH`, and `MAJOR` is kept for changes that remake the game or break saved data.

The number lives in `frontend/package.json` and is shown in the bottom bar of every screen. To release a new one, in the pull request that prepares it:

1. In `frontend/`, `npm version minor --no-git-tag-version` (or `patch`, `major`).
2. Describe it in [CHANGELOG.md](CHANGELOG.md) and in the patch notes (a dialog opened from the bottom bar, which also opens on its own the first time a logged in user opens the app after an update): a new entry in `frontend/src/app/PatchNotes/releases.ts` with its texts in `i18n/`.

## Frontend deployment

The frontend is deployed on [Vercel](https://vercel.com) (project `poke-game`, root directory `frontend/`) from `master`: merging `dev` into `master` publishes it. Other branches are not deployed. Settings live in `frontend/vercel.json`.

Only the prerendered static site is published. Vercel forwards `/api` to the [backend on Render](#deployment), except the live connection of a trade between friends (a WebSocket): the browser opens it straight to the API, as Vercel cuts what it forwards after 120 seconds.

## Trainer cards and themes

Logged in users open their trainer card, a dialog with their data, medals and caught Pokémon, from the menu at the left of the screen (behind the menu button of the title bar on phones). Pressing the character on the card opens another dialog to change it. The account settings (password, email, language, theme and card design) are shown as groups on that same card. What a trainer can wear and how the app looks are listed in local catalogs in `frontend/src/app/Trainer/catalog/`, with the price of each item in the shop (0 is free) and who has to be credited:

- `trainer-sprites.json`: the [Pokémon Showdown trainer sprites](https://play.pokemonshowdown.com/sprites/trainers/), of which 40 are bundled in `frontend/public/assets/trainers/` exactly as downloaded. Many are fan-made: their artists must be credited and the images must not be edited without permission. The app shows the artist next to each sprite and lists them all in Settings. Its `category` tells the leaders (anyone of a Pokémon League: gym leaders, Elite Four and champions) from the main characters.
- `rival-sprites.json`: 68 more sprites from the same place, under the same terms, in `frontend/public/assets/trainers/rivals/`. Only the rivals wear them: they have no price, are not in the shop or the character picker, and the API refuses them. Their artists are in the list of Settings too.
- `rivals.json`: who can be fought, with their name in Spanish and English and their sprite: the 40 gym leaders (with region, badge and type), the Elite Four and champion of five regions, and ten classes of nameless trainers. `rivals.ts` finds them.
- `card-styles.json`: the designs of the trainer card, each with its own layout. The classic one is free and follows the theme; the other six are bought in the shop and keep their own colours. The card shows them in a list with a preview of each.
- `themes.json`: the colour themes of the whole app. Classic Kanto is free and the other five are bought in the shop. The theme is applied with a `data-theme` attribute on the page and saved with the account (or in the browser for visitors); the shop lets you try one before buying it.

The styles follow a shared guide: theme colours as CSS variables, common buttons and three surfaces (page, card and dialog), in `frontend/src/app/theme/` and `frontend/src/styles.scss`.

Items with a price are bought once in the shop, which keeps the purchases in the backend; the API refuses to wear one that was not bought.

## Battle animations

The battle animations (`frontend/src/app/shared/BattleAnimations/`) are our own: moves, abilities, statuses, weathers and terrains are drawn on canvases in pixel art, with no images, and their sounds are in every sound pack. Their files are fetched as each battle needs them; if one does not arrive, the battle goes on with the sound of a blow and what happened.

## Battle abilities

The effects of the abilities (`backend/src/main/kotlin/dev/pokegame/battle/`) and the move flags they need (`backend/src/main/resources/pokedex/move-flags.json`) follow [Pokémon Showdown](https://github.com/smogon/pokemon-showdown) (`data/abilities.ts` and `data/moves.ts`), MIT licence, Copyright (c) Guangcong Luo and other contributors.

## Ability texts

The descriptions of the abilities and their English effects come from [PokeAPI](https://pokeapi.co) (the text of the newest game that has each ability). PokeAPI has no detailed effect in Spanish, so `scripts/ability-effects.es.json` holds our own translation of the English one. What an ability does outside battle is left out. `scripts/pokedex-data.mjs` fails when a new ability has no translation.

## Claude Code

Project instructions live in `CLAUDE.md`, with their own parts in `frontend/CLAUDE.md` and `backend/CLAUDE.md`, and settings in `.claude/settings.json` (Sonnet by default, heavy files blocked, no attribution in commits or pull requests, a status line from `.claude/statusline.mjs`).

| Piece                                 | Where               | What it does                                                                 |
| ------------------------------------- | ------------------- | ---------------------------------------------------------------------------- |
| `/tarea Task-N`, `/pista`, `/revisar` | `.claude/commands/` | Plan a task without code, ask for a hint, review before a PR                 |
| `/orquestar`, `/rapido`, `mapa`       | `.claude/skills/`   | Split a full-stack task, make a small change cheaply, find where things live |
| `/bloques`                            | `.claude/skills/`   | Run a whole topic in blocks, with one cloud session and one PR each          |
| `Explore`, `verificador`              | `.claude/agents/`   | Search the repository, run the checks and report only failures               |
| `frontend-dev`, `backend-dev`         | `.claude/agents/`   | Each works only in its own folder, used by `/orquestar`                      |

How to use them within the Pro plan limits is explained (in Spanish) in [docs/claude-code.md](docs/claude-code.md).

## Backend

Kotlin and Ktor API in `backend/`, with a PostgreSQL schema for users, sessions, captured Pokémon, wallets, inventories and purchases. Requires JDK 21, plus Docker unless you use `runLocal`.

With Docker:

```bash
cp .env.example .env   # then set POSTGRES_PASSWORD and add EMAIL_HASH_KEY
docker compose up -d
cd backend
./gradlew run
```

Without Docker, `./gradlew runLocal` (in `backend/`) starts the API with an embedded PostgreSQL. Its data is kept in `backend/.local-db`; delete that folder to start over.

`EMAIL_HASH_KEY` is a random secret of at least 32 characters (`openssl rand -base64 32`). `runLocal` does not need it.

Roles: every account is `USER`; the admin panel is for `ADMIN`, which is only given from the database (`UPDATE users SET role = 'ADMIN' WHERE username = 'ash';`). Locally, `runLocal` (and so `npm start`) reads only `LOCAL_ADMINS` from the root `.env` and makes those accounts `ADMIN` on start (comma separated usernames; restart after registering them). It does not exist in production.

Emails (the codes to sign up, recover the password or change the email) are sent through [Brevo](https://www.brevo.com) with `BREVO_API_KEY` and `EMAIL_SENDER` (`ash@example.com` or `PokeGame <ash@example.com>`). Without them, locally, each email and its code are written to the API log instead; on Render (`RENDER=true`) every email fails with a clear error.

Check it at http://localhost:8080/health, or http://localhost:8080/health/db to include the database. Database migrations run on startup.

| Endpoint                                      | Description                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`                     | Start signing up with `username`, `email`, `password` and `language`: emails a 6-digit code and answers 202 with a `registrationToken`, `resendAfterSeconds` and `expiresInSeconds` (the code lasts 10 minutes); 400 if invalid, 409 if the username is taken. An email already in use gets a notice instead of the code, with the same answer                  |
| `POST /api/auth/register/verify`              | Create the account with `{ registrationToken, code }` and log it in (201 with a session); 400 for a wrong code, 410 once expired, 429 after 5 wrong codes, 409 if someone took the username or email meanwhile                                                                                                                                                  |
| `POST /api/auth/register/resend`              | A new code, as `{ registrationToken, email }`, replacing the previous one; 429 if asked for too soon or too often                                                                                                                                                                                                                                               |
| `POST /api/auth/login`                        | Log in with `username` and `password` (200 with a session, or 401 if they do not match); after 5 failures in 15 minutes for a username, 429 with `Retry-After`                                                                                                                                                                                                  |
| `POST /api/auth/logout`                       | End the session of the token sent (204)                                                                                                                                                                                                                                                                                                                         |
| `GET /api/auth/me`                            | The logged in user (401 without a valid session)                                                                                                                                                                                                                                                                                                                |
| `POST /api/auth/password/forgot`              | Recover a password from `{ email, language }`: answers 202 with an `operationToken` whether the email has an account or not; `/resend`, `/verify` (`{ operationToken, code }`) and `/reset` (`{ operationToken, password }`) under the same path follow; resetting logs out every device                                                                        |
| `POST /api/auth/password/change`              | Change the password of the logged in user with `{ currentPassword, newPassword }` (204); logs out the other devices, 403 if the current password is wrong                                                                                                                                                                                                       |
| `POST /api/auth/email/change`                 | Change the email in three steps: `{ email, password }` with the current email sends it a code, `/verify-current` checks it, `/new` sends a code to the new email and `/verify-new` saves it and logs out the other devices; `/resend` sends the code of the current step again                                                                                  |
| `PATCH /api/trainer`                          | Change `trainerSprite`, `cardStyle`, `theme`, `language` (`en` or `es`) or several of them for the logged in user (200 with the user, 400 if nothing or something invalid is sent, 403 for a character, card design or theme on sale that was not bought)                                                                                                       |
| `GET /api/admin/confirm`                      | Only for ADMIN: until when this session may use the admin panel (`{ "expiresAt": null }` when it must type the password again)                                                                                                                                                                                                                                  |
| `POST /api/admin/confirm`                     | Only for ADMIN: `{ password }` opens the admin panel for 15 minutes in this session (400 for a wrong password, 429 after 5 failures in 15 minutes)                                                                                                                                                                                                              |
| `GET /api/admin/users?query=&offset=&limit=`   | Confirmed ADMIN: `{ users: [{ id, username, role }], total }`, searched by name, with the own account first (401 without session, 403 if not ADMIN, 428 without a recent confirmation)                                                                                                                                                                         |
| `PUT /api/admin/users/{id}/role`              | Confirmed ADMIN: `{ role }`, USER or TESTER (204; 409 with `code: TARGET_IS_ADMIN` for an ADMIN, 404 if the user does not exist)                                                                                                                                                                                                                               |
| `POST /api/admin/users/{id}/batch`            | Confirmed ADMIN: `{ operation: give or remove, resources: [{ itemId or currency or pokemonId + shiny + level, quantity }] }` (`level` 2 to 100 when giving a Pokemon, none when removing) applies as much of each as fits or as there is, with one notice and one history line; answers each with `applied`. An `itemId` may also be an item to hold: `quantity` 1, as there is one of each, but for its berries; taking one that is equipped takes it off its Pokemon |
| `GET /api/admin/users/{id}/items`            | Confirmed ADMIN: `{ objects }`, the ids of the items to hold the account has but the berries, which cannot be given again (404 if the user does not exist) |
| `GET /api/admin/batches`                      | Confirmed ADMIN: the last batch of each account, the newest first (5 accounts at most) |
| `GET /api/admin/sets`                       | Confirmed ADMIN: the saved batches, as `{ sets: [{ id, name, icon, iconUrl, resources, limit, expired }] }` |
| `POST /api/admin/sets`                      | Confirmed ADMIN: `{ name, icon, resources }` saves a batch (201; `PUT /api/admin/sets/{id}` changes it); `icon` is `game:<asset path>` or `sprites:<path in PokeAPI/sprites>`, copied into the database; optional `limit: { uses, reset: DAILY, HOURS, DAYS, WEEKS or DATES, every?, from?, to? }` for testers (5 per day when new, kept when changing) (400 with `code: EMPTY_NAME`, `INVALID_RESOURCE`, `INVALID_ICON` or `INVALID_LIMIT`, 502 `ICON_UNAVAILABLE`, 404 `SET_NOT_FOUND`) |
| `DELETE /api/admin/sets/{id}`               | Confirmed ADMIN: delete a saved batch (204); `POST /api/admin/sets/{id}/apply` gives it to the own account and answers like the batch route |
| `GET` · `PUT /api/admin/starting-batch`      | Confirmed ADMIN: `{ resources }` every new trainer gets (at most 100 Pokémon) |
| `GET /api/tester/sets`                       | Only TESTER: `{ now, sets: [{ id, name, icon, iconUrl, resources, limit, usesLeft, periodStartedAt, resetsAt, expiresAt }] }`, the sets offered now (403 with `code: NOT_TESTER`) |
| `POST /api/tester/sets/{id}/apply`           | Only TESTER: takes a use and gives the set to the own account, answering `{ now, set, resources }` (409 `NO_USES`, 404 `SET_NOT_FOUND`) |
| `GET /api/set-icons/{id}`                    | The copy of a sprite used as a set icon |
| `GET /api/captures`                           | Pokémon captured by the logged in user, as `{ pokemonId, quantity }` (copies of each)                                                                                                                                                                                                                                                                           |
| `POST /api/encounters`                        | The server makes a wild Pokemon, as `{ encounterId, pokemonId, level, shiny, rarity, types }`; without a session it takes the wallet `token` of the visitor and answers with one, 400 if it is invalid                                                                                                                                                           |
| `PUT /api/captures/encounter/{encounterId}`   | Catch it and pay for it (201), or only pay when the Boxes are full (200, `saved: false`); 404 unknown or replaced, 409 already used, 410 expired (30 minutes)                                                                                                                                                                                                    |
| `GET /api/captures/copies`                    | Every copy with its data, stats, Box and slot, as `{ copies, boxSize, boxes }` in the order of the Boxes                                                                                                                                                                                                                                                         |
| `DELETE /api/captures/copies/{copyId}`        | Release that copy; answers with the copies of its species left, 404 if it is not the user's, 409 if it is protected                                                                                                                                                                                                                                             |
| `POST /api/captures/copies/release`           | Release several copies, as `{ "copyIds": [3, 7] }`; answers with every copy left, and releases none when one is not the user's (404) or is protected (409)                                                                                                                                                                                                      |
| `PUT /api/captures/copies/{copyId}/protected` | Protect a copy from being released, or take the protection off, as `{ "protected": true }`; answers with every copy                                                                                                                                                                                                                                             |
| `PUT /api/captures/copies/{copyId}/position`  | Move a copy to `{ "box": 1, "slot": 4 }`, swapping with the one there; answers with every copy                                                                                                                                                                                                                                                                  |
| `POST /api/captures/copies/move`              | Move several copies, as `{ "copyIds": [3, 7], "box": 2, "slot": 0 }`, to the free slots of that Box from that slot on; answers with every copy, 409 if they do not fit                                                                                                                                                                                          |
| `POST /api/captures/copies/sort`              | Sort one Box, as `{ "box": 1 }`, or every Box with `{}`, by Pokédex number; answers with every copy                                                                                                                                                                                                                                                             |
| `POST /api/captures/import`                   | Add the copies caught before logging in, as `{ "copies": [{ "seal": "...", "protected": false }] }`; answers with every copy and `notStored`, 400 on an invalid seal or more than 3000                                                                                                                                                                           |
| `GET /api/wallet`                             | Balance of the logged in user, as `{ pokedollars, shinyTokens }`                                                                                                                                                                                                                                                                                                |
| `POST /api/wallet/import`                     | Add the wallet earned before logging in, as `{ "token": "..." }` signed by the server; answers with `earned` and the `wallet`, 400 if the signature is wrong, 409 if it was added already                                                                                                                                                                       |
| `POST /api/arcade/finish`                     | End the arcade game being played (the streak goes on); `POST /api/arcade/captures` pays a capture at once and `POST /api/arcade/escapes` ends the game and the streak                                                                                                                                                                                           |
| `GET /api/arcade/ranking`                     | The 20 best arcade trainers and the place of the logged in user, as `{ top, me }`                                                                                                                                                                                                                                                                               |
| `POST /api/guest-wallet/arcade`               | No session: pay an arcade game of a visitor, as `{ "captures": 3, "token": "..." }`; answers like the one above                                                                                                                                                                                                                                                 |
| `GET /api/inventory`                          | Poké Balls of the logged in user, as `{ pokeballs: [{ id, quantity }], berries, cosmetics, starterPack, starterBatch }`; the first time it gives the starting batch, told in `starterBatch` (`starterPack` is how many Pok� Balls are in it)                                                                                                                                                                                      |
| `POST /api/inventory/throws`                  | Spend one ball on a throw in the story mode, as `{ "ball": "poke-ball" }`; answers with the inventory, 409 if there is none of it                                                                                                                                                                                                                               |
| `POST /api/inventory/berries`                 | Use a berry, as `{ "berry": "..." }`, which works for a while in place of the one before; answers with the inventory, 400 for an unknown berry, 409 if there is none                                                                                                                                                                                            |
| `POST /api/inventory/rescue`                  | One basic ball for a trainer with none left, at most 5 a day; answers with `granted`, `rescuesLeft` and the inventory, 409 while there are balls                                                                                                                                                                                                                |
| `POST /api/shop/checkout`                     | Buy a cart at once, as `{ "items": [{ "kind": "ball", "id": "poke-ball", "quantity": 10 }] }` (`kind` is `ball`, `berry`, `card-style`, `trainer-sprite` or `theme`); answers with `charged`, the gift balls, the `wallet` and the inventory; 400 for an invalid cart, 402 without enough money, 409 for a cosmetic already bought, and then nothing is charged |
| `POST /api/guest-wallet/inventory`            | No session: the inventory of a visitor, giving the starting batch the first time (items and money go into the wallet, `copies` carries the sealed ones and the browser keeps the Pok�mon); `/berries`, `/throws`, `/rescue` and `/checkout` under the same path work like the ones above, each with the `token` of the wallet and answering with the new one                                                                                                               |
| `GET /api/effects`                            | Throw effects the logged in user has seen, for the effect guide on any device; `POST /api/effects` with `{ "effects": [...] }` adds more                                                                                                                                                                                                                        |

Login and the verified register answer `{ "token": "...", "user": { "id": 1, "username": "ash", "createdAt": "2026-12-05T10:00:00Z", "trainerSprite": null, "cardStyle": null, "language": null, "theme": null, "role": "USER", "alwaysShiny": false } }`; `/api/auth/me` answers that same user. Every other request sends the token as `Authorization: Bearer <token>`; the capture endpoints answer 401 without it. Each user only sees, adds and releases their own captures.

Every reward is worked out by the server, with the amounts in `backend/src/main/kotlin/dev/pokegame/wallet/RewardConfig.kt`: the browser only says what happened. Likewise the shop: the prices, the starter pack, the rescue balls and the gift of a Premier Ball for every 10 balls bought are in `backend/src/main/kotlin/dev/pokegame/shop/ShopConfig.kt` and `CosmeticCatalog.kt`, and the server works out every total. The frontend shows the same prices from `frontend/src/app/Shop/ball-prices.json` and the trainer catalogs, and a backend test checks they agree. Every Poké Ball catches the same but the Master Ball, which never fails and is not offered in the arcade, where balls are not spent: in the others only how they look and move changes. The first capture bonus is noted in its own table, so releasing a species and catching it again does not pay it twice. A visitor's wallet travels as a token the server signs with a key derived from `EMAIL_HASH_KEY`, so it cannot be changed in the browser, and each one is added to an account once.

Passwords need at least 8 characters with an uppercase and a lowercase letter, and are stored as bcrypt hashes. Emails are not stored, only an HMAC of them keyed with `EMAIL_HASH_KEY`, which is enough to find an account when its owner types the address again, for example to recover a password. Codes sent by email are kept only as hashes too. Session tokens are 256 random bits; the database keeps only their SHA-256 hash, in the `sessions` table. A session lasts 30 days, and logging out deletes it. Credentials are protected in transit by HTTPS.

Accounts:

- **Sign up with a code**: the account is created only after typing the 6-digit code emailed to the address (10 minutes, 5 tries, a new one on demand). Until then the registration waits in `pending_registrations` and keeps its username reserved. An email already in use gets a notice instead of a code, so the answer never tells whether an address has an account.
- **Emails**: codes and notices go out through Brevo (see above), spaced out and capped per address and hour in `email_sends`.
- **Forgotten password**: a code sent to the email of the account allows a new password, which logs out every device. Asking for an unknown address gets the same answer.
- **Change password or email** from the trainer card: the password needs the current one; the email needs the password and a code to the current address, then a code to the new one. Both log out the other devices.
- **Login limit**: after 5 failed logins in 15 minutes for a username, the API answers 429 with `Retry-After`.

The accounts made before the codes existed were deleted by the `V21` migration, with all their data. A browser that still keeps one of those sessions gets a 401, drops it and goes on as a visitor, keeping what it caught without an account.

### Frontend and backend together

1. Start the API with one of the options above.
2. In `frontend/`, `npm start`. The dev server forwards `/api` to http://localhost:8080 (`frontend/proxy.conf.json`).
3. Open http://localhost:4200, sign up (without Brevo the code is in the API log), go to the capture minigames and throw a Poké Ball: the Pokémon is revealed in the Pokédex once the API has saved it. Releasing it from the Pokédex, after solving a captcha, hides it again.
4. Reload the page, or log out and back in, to see it was stored for your user only.

The session is kept in the browser's `localStorage`, so it survives reloads. Logging in is optional: without a session the game works with the progress (captures, Boxes and trainer look) kept in `localStorage` too, and logging in or signing up, from a dialog over any page, moves the captures to the account through `POST /api/captures/import`, and the money through `POST /api/wallet/import`. Only the arcade ranking and the features that need the API ask for an account.

This proxy only exists in the dev server. In production, Vercel forwards `/api` (`frontend/vercel.json`).

`./gradlew check` runs the tests and requires 80% coverage. Tests share one embedded PostgreSQL started once for the whole run, so they do not need Docker.

### Deployment

The API is deployed to [Render](https://render.com) from `render.yaml` as a Docker web service (`backend/Dockerfile`). The PostgreSQL database is hosted on [Neon](https://neon.com).

First time only:

1. Create a Neon project in the Frankfurt region (`aws-eu-central-1`) and copy its direct connection string (connection pooling off).
2. In the Render dashboard, choose **New > Blueprint** and connect this repository with the `master` branch.
3. Fill in the variables Render asks for, then apply the Blueprint:

| Variable            | Value                       |
| ------------------- | --------------------------- |
| `DATABASE_URL`      | The Neon connection string  |
| `POSTGRES_USER`     | The user in that string     |
| `POSTGRES_PASSWORD` | The password in that string |
| `BREVO_API_KEY`     | The Brevo API key           |
| `EMAIL_SENDER`      | The sender of the emails    |
| `LIVE_ORIGINS`      | The address of the website  |

Render generates `EMAIL_HASH_KEY` itself. Do not change it: the stored email hashes would stop matching.

The API ignores the credentials inside `DATABASE_URL` and uses the other two variables. Never commit these values.

`LIVE_ORIGINS` is the list of pages that can open a live connection, comma separated: the address of the website as the browser shows it, like `https://example.com`. Until it is set, trades in person are rejected in production. An existing service does not ask for it: add it under **Environment** before publishing.

After that, every push to `master` that changes `backend/` is deployed once CI passes. CI also builds the image and checks `/health/db` against a temporary database.

#### Staying awake on the free plans

Render's free plan puts a service to sleep after 15 minutes without traffic, and waking it takes about a minute. To avoid that, the API requests its own public URL (`RENDER_EXTERNAL_URL`, set by Render) at `/health` every 10 minutes. One service running all month fits in the 750 free hours of a Render workspace; a second free service would not. The task cannot wake a service that is already stopped, which a deploy or a manual restart does.

Neon is deliberately allowed to suspend after 5 idle minutes: it wakes up by itself with the next query, and keeping it awake all month would exceed the free compute quota. So nothing periodic may query the database: Render's health check and the keep-alive use `/health`, which does not touch the database, and the connection pool closes idle connections. `/health/db` queries it, so do not point an uptime monitor there. A request that gets no answer from the database within 30 seconds fails instead of hanging.
