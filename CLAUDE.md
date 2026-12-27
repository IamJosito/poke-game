# Poke Game

Pokédex en Angular (`frontend/`) con API en Kotlin/Ktor (`backend/`). Los Pokémon de https://pokeapi.co se consiguen superando minijuegos.
Las instrucciones propias de cada parte están en `frontend/CLAUDE.md` y `backend/CLAUDE.md` (se cargan solas al tocar esos archivos).

## Cómo ayudarme

- Responde en español. Código, commits y PRs en inglés.
- Antes de proponer una solución, mira cómo está hecho en el repo. Para saber dónde está cada cosa, usa la skill `mapa` antes de explorar.
- Cada tarea pedida en un chat nuevo que cambie archivos termina en una PR, sin que lo pida:
  1. Antes de editar, crea una rama provisional `wip-<tema>` desde `origin/dev` (el número se pone en el paso 3). Si la carpeta tiene cambios sin commit de otra tarea, trabaja en un worktree aparte.
  2. Mientras trabajas, ejecuta solo los tests de lo que tocas (`npm run test:some -- --include=<carpeta o spec>` en el frontend, `./gradlew test --tests "dev.pokegame.<paquete>.*"` en el backend). Al terminar, una sola vez, el `check` completo de cada parte tocada con el subagente `verificador`. Si falla, arréglalo (como mucho dos rondas); si sigue fallando, no subas nada y avísame.
  3. Justo antes del primer commit, calcula N (ver «Convenciones») y renombra la rama a `Task-N`. Haz commit solo de los archivos de la tarea, push y abre la PR a `dev` siguiendo la plantilla, todo seguido. Si GitHub le da otro número a la PR, corrige solo su título (renombrar la rama la cerraría) y avísame. Si `gh` no está disponible, ábrela desde el navegador.
  4. Los cambios posteriores del mismo chat van a la misma rama y PR. Nunca hagas el merge.
- Fuera de ese flujo, no hagas commit ni push sin que lo pida. No añadas dependencias sin que lo pida.
- Tests con cobertura mínima del 80%. Snapshots solo en el frontend; en el backend, aserciones explícitas y nunca snapshots.

## Hecho cuando (repásalo antes de la PR)

- Lo nuevo tiene tests (spec con snapshot en el frontend, aserciones explícitas en el backend) y los tests de lo que has borrado o renombrado están quitados o ajustados.
- Reutilizas lo que ya existe en `shared/`, `store/` y `services/` antes de crear algo nuevo, y sigues el patrón del componente o la ruta más parecida.
- Textos en `es.json` y `en.json`, colores del tema y pantallas nuevas probadas también en móvil (390 × 844).
- Si añades una pantalla, ruta, paquete del backend o migración, actualiza la skill `mapa` en la misma PR.
- La PR lleva un "How I tested it" corto: qué se ejecutó y qué hay que mirar a mano.

## Ahorro de tokens (importante: plan Pro)

- Busca con Grep/Glob antes de leer. Lee solo los trozos que necesites, no archivos enteros grandes.
- No vuelvas a leer un archivo que ya has leído en esta conversación si no ha cambiado. Lanza a la vez las búsquedas y lecturas que no dependan entre sí.
- Edita con cambios puntuales; no reescribas un archivo entero para cambiar unas líneas.
- No leas `package-lock.json`, `dist/`, `build/`, `node_modules/`, fuentes ni imágenes. Los `.snap` y los JSON de catálogo (`species.json`, `i18n/*.json`) solo con Grep.
- Para el `check` final (o cualquier comprobación con salida larga), delega en el subagente `verificador`: solo vuelve el resumen de fallos. Los tests puntuales de lo que tocas puedes lanzarlos tú, redirigiendo la salida a un archivo y mirando solo el final o los errores.
- Tareas pequeñas o de una sola parte: hazlas tú, sin subagentes. Usa `frontend-dev` y `backend-dev` solo si la tarea toca las dos partes (ver skill `orquestar`).
- No repitas en la respuesta el código que ya has escrito en los archivos. Resume en 2-4 líneas qué cambió.
- Si una duda se resuelve con un dato, pregúntamelo en vez de investigar a lo grande.

## Convenciones

- N es el número de la PR en su URL (`/pull/152` → `Task-152`): el último número usado en GitHub, contando PRs e issues, abiertas o cerradas, más uno. Se consulta con `gh api 'repos/IamJosito/poke-game/issues?state=all&per_page=1' --jq '.[0].number'`. Hasta la PR 151 la numeración iba aparte.
- Rama `Task-N` creada desde `dev`, commit `Task-N: Description`, PR a `dev`. Sin líneas de atribución ("Generated with Claude Code", `Co-Authored-By`, enlaces de sesión) en commits ni PRs.
- `master` es lo publicado: sin push directo, solo recibe PRs desde `dev`, con merge commit (sin squash ni rebase).
- La versión de la app (SemVer) está en `frontend/package.json`: se sube solo al preparar una publicación, anotándola en `CHANGELOG.md` y en `frontend/src/app/PatchNotes/releases.ts` (ver "Versioning" en `docs/development.md`).
- Repo público: nunca subas tokens, claves ni `.env`.
- El `README.md` es solo la portada (qué es, capturas y arranque); los detalles van en `docs/` (`development`, `architecture`, `api`, `deployment`, `credits`). Son públicos: nada de administración ni detalles internos de seguridad.
- Plan y tareas pendientes en `docs/roadmap.md`. Documentos de diseño en `docs/design/` (local, fuera de git).

## Compact instructions

Al compactar, conserva: la rama y número de tarea, los archivos tocados, las decisiones tomadas, los fallos pendientes y el siguiente paso. Descarta salidas de tests y contenidos de archivos ya leídos.
