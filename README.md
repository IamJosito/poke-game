<div align="center">

<img src="frontend/public/favico.png" alt="" width="72">

# Poke Game

**Catch, train and battle 649 Pokémon in your browser.**<br>
A pixel art Pokédex that grew into a whole game, on desktop and mobile, in English and Spanish.

[![CI](https://github.com/IamJosito/poke-game/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/IamJosito/poke-game/actions/workflows/ci.yml)
![Angular 21](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![Kotlin](https://img.shields.io/badge/Kotlin-Ktor-7F52FF?logo=kotlin&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

<img src="docs/images/battle.webp" alt="A battle against Clair: Charizard uses Flamethrower and Dragon Claw on Altaria" width="800">

</div>

## What you can do

|     | Mode                | What it has                                                                                   |
| --- | ------------------- | --------------------------------------------------------------------------------------------- |
| 🏅  | **Gym Leaders**     | 40 leaders and 8 badges, then the Elite Four, the Champion and a hard mode                    |
| 🌿  | **Pokémon Battles** | 8 zones of wild Pokémon to weaken and catch, trainers to beat and a random tournament         |
| ⚔️  | **Battle engine**   | Over 800 moves, abilities, held items, weather and terrain, with our own pixel art animations |
| 🎮  | **Arcade**          | Shrinking circle, memory, reflexes and battle streaks, each with its ranking                  |
| 👥  | **Friends**         | Live battles and trades, gifts and online status                                              |
| 🎒  | **Everything else** | Training, shop, crafting, a farm and a mine, 10 themes and 7 trainer card designs             |

You can try it without an account: catching works right away. An account adds everything else.

## Screenshots

|                     Home                     |                      Gym Leaders                      |
| :------------------------------------------: | :---------------------------------------------------: |
|    ![Home screen](docs/images/home.webp)     | ![Gym leaders by badge](docs/images/gym-leaders.webp) |
|               **Battle zones**               |                      **Pokédex**                      |
| ![Tall grass zones](docs/images/zones.webp)  |  ![Lucario in the Pokédex](docs/images/pokedex.webp)  |
|                  **Arcade**                  |                   **Trainer card**                    |
| ![Arcade minigames](docs/images/arcade.webp) |    ![Trainer card](docs/images/trainer-card.webp)     |

<div align="center">

**And on your phone**

<img src="docs/images/mobile.webp" alt="Home, a wild battle, the gym leaders and the trainer card on a phone" width="800">

</div>

## Quick start

You need **Node 24** and **JDK 21**. No Docker and no configuration: the database is embedded.

```bash
git clone https://github.com/IamJosito/poke-game.git
cd poke-game
npm start
```

Open http://localhost:4200 once it says it is ready. The first run takes a few minutes, as it downloads the dependencies.

## How it is built

```mermaid
flowchart LR
    B["Browser<br>Angular 21 · signals · GSAP"] -- "REST · SSE · WebSocket" --> A["API<br>Kotlin · Ktor"]
    A -- Exposed --> D[("PostgreSQL")]
    B -- "sprites and texts" --> P["PokeAPI"]
```

| Folder      | What is in it                                          |
| ----------- | ------------------------------------------------------ |
| `frontend/` | The Angular app                                        |
| `backend/`  | The API, the battle engine and the database migrations |
| `scripts/`  | Local start and the generators of the Pokémon data     |
| `docs/`     | The documentation below                                |

## Documentation

| Document                                               | What it covers                                      |
| ------------------------------------------------------ | --------------------------------------------------- |
| [Development](docs/development.md)                     | Running each part, scripts, branches and versions   |
| [Architecture](docs/architecture.md)                   | How the frontend, the API and the data fit together |
| [API](docs/api.md)                                     | The endpoints of the game                           |
| [Deployment](docs/deployment.md)                       | Vercel, Render and Neon                             |
| [Roadmap](docs/roadmap.md) · [Changelog](CHANGELOG.md) | What is next and what has changed                   |
| [Claude Code](docs/claude-code.md)                     | How it is used in this repository (in Spanish)      |

## Credits

Data and sprites from [PokeAPI](https://pokeapi.co); trainer sprites and battle rules from [Pokémon Showdown](https://pokemonshowdown.com). Many trainer sprites are fan-made: see [the full credits](docs/credits.md).

<sub>A fan project, not affiliated with Nintendo, Game Freak or The Pokémon Company. Pokémon and its names are their trademarks.</sub>
