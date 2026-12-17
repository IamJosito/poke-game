# Backend (Kotlin + Ktor)

Kotlin, Ktor, Exposed, Flyway y PostgreSQL. Paquete `dev.pokegame`, una carpeta por dominio (`auth`, `captures`, `wallet`, `shop`, `users`...) con `*Routes.kt` y `*Repository.kt`.

## Comandos (en `backend/`)

- `./gradlew runLocal`: API con PostgreSQL embebido (sin Docker), datos en `backend/.local-db`
- `./gradlew run`: API en http://localhost:8080 contra el Postgres de `docker compose up -d` (en la raíz, requiere `.env`)
- `./gradlew compileKotlin compileTestKotlin`: compilar (la comprobación de Claude Code antes de la PR)
- `./gradlew check`: tests y cobertura mínima del 80% (lo ejecuta Muse, no Claude Code)
- `./gradlew test --tests "dev.pokegame.<paquete>.*"`: solo los tests de un dominio

## Convenciones

- Cada cambio de esquema va en una migración nueva en `src/main/resources/db/migration` (`V<n>__description.sql`, el siguiente número libre). No edites migraciones ya publicadas.
- Tests (los escribe y ejecuta Muse, no Claude Code) en `src/test/kotlin` con la misma estructura de paquetes, usando `support/` (`TestApi`, `TestDatabase`, `TestClock`, `TestMailbox`) con aserciones explícitas (`assertEquals`, `assertTrue`…). Nada de snapshots en el backend: ni `.snap` ni helpers que los generen.
- Errores con `ErrorResponse`. Rutas que requieren sesión, con `sessions/Authentication.kt`.
- Configuración por variables de entorno (ver `.env.example`); nunca valores reales en el código.
- No leas `build/`, `.gradle/` ni `.local-db/`.
