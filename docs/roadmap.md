# Roadmap

## Task-2: Project setup and fixes

- [x] CI, Prettier, first tests, Claude Code configuration
- [x] Dependency security updates
- [x] Component, store, service and style fixes
- [x] Lazy loaded route to keep the initial bundle under 500 kB

## MVP

- [ ] Task-3: Pokédex list
- [ ] Task-4: Pokémon detail view
- [ ] Task-5: Captured state saved in LocalStorage
- [x] Task-6: Capture minigame (shrinking circle), done in Task-25

## Interface

- [x] Task-19: Main menu after logging in, handheld-style Pokédex and a section for the capture minigames (with a temporary wild encounter until they exist), and releasing Pokémon after a captcha
- [x] Task-20: Loading screen that downloads the data and images before showing the app
- [x] Task-22: Detail window over the Pokédex for caught Pokémon: types, description, stats, abilities, evolutions and the sprites of every generation (male or female, normal or shiny)
- [x] Task-23: Trainer menu in the bottom left corner (trainer card, settings and log out), trainer card dialog with a choice of character and card style, 40 bundled sprites, and local catalogs with prices and credits
- [x] Task-25: Shrinking circle minigame: the ball is dragged and flicked at a Pokémon that moves according to how wild it is, with the 38 Poké Balls of PokeAPI chosen in a dialog, each with its own catch strength and animation
- [x] Task-26: Screens fitted to small phones (375x667), a landscape behind the capture minigame according to the type of the wild Pokémon, impact effects drawn around the ball, full screen on phones (a button, or adding the game to the home screen), smooth movements of the wild Pokémon, a capture card that keeps its size with the ground under the Pokémon on every screen, and translated type labels with their icons
- [x] Task-27: Original sound effects and music made by a small Web Audio synthesizer (no audio files): clicks on buttons and links, blips in the Pokédex, every moment of a catch (throw, hit, wobbles, fanfare, break out, flee), a tune for the menus, the Pokédex and the wild encounters, a floating mute button (in the menu on phones) and sound settings (effects, music and volume)
- [x] Task-28: Memory minigame: the wild Pokémon flashes a pattern over five lights to be repeated, longer and faster the rarer it is (3, 5, 7 and 10 lights), with three attempts, a note per light, keys 1 to 5 and its own background; each wild Pokémon brings one of the minigames at random
- [x] Task-29: Reflex minigame: the wild Pokémon shows itself, then hides and pops up around the scene to be tapped, for less time, smaller and more times the rarer it is (3, 4, 5 and 7 taps), letting it go three times and it flees; Space or Enter also tap it, with its own hiding places according to its type. The minigames page announces the capture bar, Pokémon Ranger and the shop
- [ ] Capture bar minigame (skill check): stop a moving marker inside the right zone of a bar
- [ ] Pokémon Ranger minigame, the most complex one: circle the Pokémon with a capture line while it attacks and breaks it
- [x] Task-40: Poké Ball inventory: balls are no longer unlimited and all of them catch the same, a starter pack of 10, up to 5 rescue balls a day when none are left, and the arcade, where nothing is spent, to earn money
- [x] Task-40: Wallet with pokédollars and shiny tokens paid by the server for playing, money animations, and a shop with a cart for Poké Balls (a Premier Ball for every 10), card styles and characters, with prices and purchases kept by the API
- [ ] Medals earned with tasks, card stars, play time and Hall of Fame date
- [x] Task-30: Version 1.0.0: version shown in the main menu, with a changelog and a patch notes page, new drawings for the main menu cards (Pokédex and story mode), and the next features announced in the minigames page
- [x] Task-38: Logging in is optional: without an account the Pokédex, minigames, Box and trainer look work with the progress kept in the browser, the login and sign up pages became a dialog over any page, the captures move to the account when logging in (`POST /api/captures/import`), and the arcade ranking asks for an account
- [x] Task-39: Box tools: protect a copy (a padlock on its sprite; it cannot be released until the protection is taken off), select several copies to move them together, and a pixel art trash bin in the Box whose lid opens under the dragged Pokémon, releasing them after a warning without the captcha
- [x] Task-32: Initial bundle back under 500 kB (531 kB to 464 kB): PrimeNG and its theme load only with the pages that use them
- [ ] More Pokémon to catch (the first five generations for now; how many species there are is only in `scripts/species-limit.json`)
- [ ] Market to buy and sell duplicate Pokémon and earn money (needs several captures of the same Pokémon)
- [ ] Reputation system
- [ ] Shiny Pokémon captures
- [x] Task-33: Arcade mode (any minigame, for fun, nothing is saved) next to the story mode (the capture minigame, which fills the Pokédex), and several copies of every Pokémon of the 151, except the legendary ones, which stay unique
- [ ] More settings (to be decided)

## Backend

- [x] Task-9: Ktor project, PostgreSQL schema, migrations and health check
- [x] Task-15: Register and login with bcrypt; emails stored only as a keyed hash
- [x] Task-17: Login and sign up pages, sessions with logout, captures per user
- [ ] Rate limiting on login
- [ ] Password recovery by email (needs an email provider)
- [x] Save and list captured Pokémon
- [x] Connect the Angular app to the API (dev proxy)
- [x] Task-14: Automatic backend deployment on Render
- [x] Task-13: Deploy the frontend to Vercel from `master` and forward `/api` to Render
- [x] Task-18: Keep the API awake on Render while letting the Neon database suspend

## Known issues

- Remaining `npm audit` warnings are in development dependencies

## Later

- v2: rarity, dynamic difficulty, capture stats
- v3: radar search, experience, achievements, ranking, animations
