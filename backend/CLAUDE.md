# Backend (Kotlin + Ktor)

Kotlin, Ktor, Exposed, Flyway y PostgreSQL. Paquete `dev.pokegame`, una carpeta por dominio (`auth`, `captures`, `wallet`, `shop`, `users`...) con `*Routes.kt` y `*Repository.kt`.

## Comandos (en `backend/`)

- `./gradlew runLocal`: API con PostgreSQL embebido (sin Docker), datos en `backend/.local-db`
- `./gradlew run`: API en http://localhost:8080 contra el Postgres de `docker compose up -d` (en la raíz, requiere `.env`)
- `./gradlew check`: tests y cobertura mínima del 80% (no necesita Docker)
- `./gradlew test --tests "dev.pokegame.<paquete>.*"`: solo los tests de un dominio
- `./gradlew test -PupdateSnapshots`: aceptar cambios de snapshots

## Convenciones

- Cada cambio de esquema va en una migración nueva en `src/main/resources/db/migration` (`V<n>__description.sql`, el siguiente número libre). No edites migraciones ya publicadas.
- Tests en `src/test/kotlin` con la misma estructura de paquetes, usando `support/` (`TestApi`, `TestDatabase`, `TestClock`, `TestMailbox`) y `assertMatchesSnapshot`. Snapshots en `src/test/resources/snapshots/`.
- Errores con `ErrorResponse`. Rutas que requieren sesión, con `sessions/Authentication.kt`.
- Configuración por variables de entorno (ver `.env.example`); nunca valores reales en el código.
- No leas `build/`, `.gradle/` ni `.local-db/`.
