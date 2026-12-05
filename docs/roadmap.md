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
- [ ] Task-6: Capture minigame (shrinking circle)

## Backend

- [x] Task-9: Ktor project, PostgreSQL schema, migrations and health check
- [x] Task-15: Register and login with bcrypt; emails stored only as a keyed hash
- [ ] Refresh and logout (JWT and refresh tokens), with rate limiting on login
- [ ] Password recovery by email (needs an email provider)
- [x] Save and list captured Pokémon (single local player until login exists)
- [x] Connect the Angular app to the API (dev proxy)
- [x] Task-14: Automatic backend deployment on Render
- [x] Task-13: Deploy the frontend to Vercel from `master` and forward `/api` to Render
- [x] Task-18: Keep the API awake on Render while letting the Neon database suspend

## Known issues

- `text-redDark-500` in the home title is not a defined color, so the title shows in the default color
- Remaining `npm audit` warnings are in development dependencies

## Later

- v2: rarity, dynamic difficulty, Poké Ball types, capture stats
- v3: radar search, experience, achievements, ranking, animations
