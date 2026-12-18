# Poke Game

Pokédex en Angular (`frontend/`) con API en Kotlin/Ktor (`backend/`). Los Pokémon de https://pokeapi.co se consiguen superando minijuegos.
Las instrucciones propias de cada parte están en `frontend/CLAUDE.md` y `backend/CLAUDE.md` (se cargan solas al tocar esos archivos).

## Cómo ayudarme

- Responde en español. Código, commits y PRs en inglés.
- Antes de proponer una solución, mira cómo está hecho en el repo. Para saber dónde está cada cosa, usa la skill `mapa` antes de explorar.
- Cada tarea pedida en un chat nuevo que cambie archivos termina en una PR, sin que lo pida:
  1. Antes de editar, crea la rama `Task-N` (el siguiente número libre) desde `origin/dev`. Si la carpeta tiene cambios sin commit de otra tarea, trabaja en un worktree aparte.
  2. Al terminar, solo compila la parte tocada (subagente `verificador`). Si no compila, arréglalo; no ejecutes tests ni `check`.
  3. Haz commit solo de los archivos de la tarea, push y abre la PR a `dev` siguiendo la plantilla (resumen breve, riesgos y cómo probarlo a mano). Si `gh` no está disponible, ábrela desde el navegador.
  4. Los cambios posteriores del mismo chat van a la misma rama y PR. Nunca hagas el merge.
- Fuera de ese flujo, no hagas commit ni push sin que lo pida. No añadas dependencias sin que lo pida.

## Reparto con Muse (revisor externo)

- Tú diseñas, estructuras e implementas. Muse revisa las PRs, ejecuta `npm run check` / `./gradlew check`, hace la pasada visual y escribe o actualiza los tests y snapshots en la misma rama `Task-N`.
- Tú no escribes tests nuevos, ni ejecutas ni revisas tests, ni lees logs largos. Excepción: si borras o renombras una ruta, endpoint, componente o función, elimina o ajusta en la misma PR las specs que dependían de ello, sin ejecutarlas. Cualquier otro test que estorbe, no lo toques: Muse lo ajusta.
- Si te paso comentarios de Muse (o uso `/corregir`), corrige solo lo señalado en esa rama, sin reexplorar el repo.
- La comunicación con Muse es la PR y yo; no hay canal directo.
- Una PR solo se puede mergear con el CI en verde y la etiqueta `qa-passed`, que pone solo Muse. Nunca la pongas ni la quites; un push nuevo la quita sola (workflow `QA`). Las PRs que solo tocan `*.md`, `docs/`, `.claude/` o `.github/` no necesitan a Muse.

## Ahorro de tokens (importante: plan Pro)

- Busca con Grep/Glob antes de leer. Lee solo los trozos que necesites, no archivos enteros grandes.
- No leas `package-lock.json`, `dist/`, `build/`, `node_modules/`, fuentes ni imágenes. Los `.snap` y los JSON de catálogo (`species.json`, `i18n/*.json`) solo con Grep.
- Para compilar, delega en el subagente `verificador`: solo vuelve el resumen de errores.
- Tareas pequeñas o de una sola parte: hazlas tú, sin subagentes. Usa `frontend-dev` y `backend-dev` solo si la tarea toca las dos partes (ver skill `orquestar`).
- No repitas en la respuesta el código que ya has escrito en los archivos. Resume en 2-4 líneas qué cambió.
- Si una duda se resuelve con un dato, pregúntamelo en vez de investigar a lo grande.

## Convenciones

- Rama `Task-N` creada desde `dev`, commit `Task-N: Description`, PR a `dev`. Sin líneas de atribución ("Generated with Claude Code", `Co-Authored-By`, enlaces de sesión) en commits ni PRs.
- `master` es lo publicado: sin push directo, solo recibe PRs desde `dev`, con merge commit (sin squash ni rebase).
- La versión de la app (SemVer) está en `frontend/package.json`: se sube solo al preparar una publicación, anotándola en `CHANGELOG.md` y en `frontend/src/app/PatchNotes/releases.ts` (ver "Versioning" en el README).
- Repo público: nunca subas tokens, claves ni `.env`.
- Plan y tareas pendientes en `docs/roadmap.md`. Documentos de diseño en `docs/design/` (local, fuera de git).

## Compact instructions

Al compactar, conserva: la rama y número de tarea, los archivos tocados, las decisiones tomadas, los fallos pendientes y el siguiente paso. Descarta salidas de tests y contenidos de archivos ya leídos.
