# Architecture

[← Back to the README](../README.md)

## Overview

| Part     | Built with                                                            |
| -------- | --------------------------------------------------------------------- |
| Frontend | Angular 21 with signals, NgRx Signals, Tailwind 3, GSAP and Web Audio |
| Backend  | Kotlin, Ktor, Exposed and Flyway                                      |
| Database | PostgreSQL                                                            |
| Tests    | Vitest with snapshots, and Kotlin tests on an embedded PostgreSQL     |

**The server decides.** It creates the wild Pokémon, plays the battles and works out every price and reward; the browser only says what the player does and draws the result.

## Frontend

In `frontend/src/app/`, each screen has its own folder and its route is loaded on demand.

| Folder                                        | What is in it                                         |
| --------------------------------------------- | ----------------------------------------------------- |
| `Home/`, `Pokedex/`, `Battle/`, `Leaders/`... | One folder per screen                                 |
| `shared/`                                     | Common components: game frame, dialogs, menus...      |
| `store/`                                      | State, as signal stores                               |
| `services/`                                   | HTTP calls and browser features                       |
| `catalog/`                                    | Pokédex data, split so each screen loads only its own |
| `i18n/`                                       | Texts in English and Spanish                          |
| `theme/`                                      | Colour themes                                         |

### Battle animations

They live in `shared/BattleAnimations/` and are our own: moves, abilities, statuses, weathers and terrains are drawn on canvases in pixel art, with no images. Each file is fetched when a battle needs it, and if one does not arrive the battle goes on without it.

### Trainer cards, characters and themes

What a trainer can wear is listed in `Trainer/catalog/`, with its price in the shop (0 is free):

| File                   | What it lists                                               |
| ---------------------- | ----------------------------------------------------------- |
| `trainer-sprites.json` | The characters a player can choose, with their artists      |
| `rival-sprites.json`   | The sprites only rivals wear, with their artists            |
| `rivals.json`          | Gym leaders, Elite Four, champions and nameless trainers    |
| `card-styles.json`     | The 7 designs of the trainer card                           |
| `themes.json`          | The 10 colour themes, applied with a `data-theme` attribute |
| `sound-styles.json`    | The styles of music and sounds                              |

## Backend

In `backend/src/main/kotlin/dev/pokegame/`, each domain (`battle/`, `captures/`, `gyms/`, `shop/`, `friends/`...) has its own package, with its HTTP routes in `*Routes.kt` and its database access in `*Repository.kt`.

- **Battle engine**: `battle/` holds it as pure code, with no database or HTTP, and splits the rules by family: moves, abilities, items, field...
- **Live features**: notices reach the browser through server-sent events, and battles and trades between friends use a WebSocket.
- **Game settings**: teams, zones and rewards are JSON files in `backend/src/main/resources/`.
- **Database**: the schema only changes with a new migration in `resources/db/migration/`.

## Pokémon data

![pokedex-data.mjs turns PokeAPI into the backend data, and pokedex-catalog.mjs turns that into the frontend catalog](images/pokemon-data.svg)

The scripts in `scripts/` download the data once and keep it in the repository, so neither the battles nor the tests depend on PokeAPI. How many species the game has is set only in `scripts/species-limit.json`. Texts and numbers that PokeAPI lacks are in the other JSON files of that folder.
