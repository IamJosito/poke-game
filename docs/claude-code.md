# Cómo usar Claude Code en este repo (plan Pro)

Guía para trabajar con calidad y que el límite semanal llegue a fin de semana. Claude Code no lee este archivo salvo que se lo pidas.

## 1. Qué hay configurado

| Pieza | Dónde | Para qué |
| --- | --- | --- |
| Instrucciones generales | `CLAUDE.md` | Flujo de tareas (rama, PR) y reglas de ahorro. Corto a propósito: se envía en cada mensaje |
| Instrucciones de frontend y backend | `frontend/CLAUDE.md`, `backend/CLAUDE.md` | Solo se cargan cuando Claude toca archivos de esa parte |
| Ajustes | `.claude/settings.json` | Sonnet por defecto, lecturas pesadas bloqueadas, sin firmas en commits ni PRs |
| Barra de estado | `.claude/statusline.mjs` | Contexto usado, límite de 5 h, límite semanal y aviso de ritmo |
| Subagente `Explore` | `.claude/agents/Explore.md` | Busca en el repo con Sonnet y esfuerzo bajo (el integrado usa Opus) |
| Subagente `verificador` | `.claude/agents/verificador.md` | Ejecuta check y tests en Haiku y devuelve solo los fallos |
| Subagentes `frontend-dev` y `backend-dev` | `.claude/agents/` | Sonnet, cada uno solo en su carpeta. Los usa `/orquestar` |
| Skill `mapa` | `.claude/skills/mapa/` | Dónde está cada cosa, para no explorar el repo en cada chat |
| `/orquestar` | `.claude/skills/orquestar/` | Tarea de frontend + backend repartida entre los subagentes |
| `/bloques` | `.claude/skills/bloques/` | Topic grande repartido en bloques: una sesión en la nube y una PR por bloque |
| `/rapido` | `.claude/skills/rapido/` | Cambio pequeño con Haiku y poco razonamiento |
| `/tarea`, `/pista`, `/revisar` | `.claude/commands/` | Planificar sin código, pedir una pista, revisar antes de la PR |

## 2. Qué se activa solo y qué activas tú

Al abrir `claude` en la raíz del repo ya se cargan `CLAUDE.md`, los ajustes y la barra de estado. En los prompts no hace falta hablar de rama, commit ni PR: lo hace siempre.

| Pieza | ¿Cuándo se usa? | ¿Le escribes tú el prompt? |
| --- | --- | --- |
| `Explore` | Solo, cuando Claude necesita buscar por el repo | No |
| `verificador` | Solo, al final de cada tarea | No. Para forzarlo: «verifica» |
| `mapa` | Solo, cuando Claude necesita saber dónde está algo | No |
| `frontend-dev` / `backend-dev` | Con `/orquestar` | No: el Claude principal les escribe el encargo |
| `/bloques` | Con el comando, o al pedir un topic por bloques | Solo el nombre del topic: él escribe los prompts |
| `/rapido`, `/orquestar`, `/tarea`, `/pista`, `/revisar` | Solo si los escribes tú | Sí: lo que pongas detrás del comando |

Tú siempre hablas con el Claude principal. Él decide y redacta lo que le pasa a cada subagente. Cada subagente empieza sin ver tu chat, así que la calidad depende de que tu prompt sea claro. Para llamar a uno a mano: `@agent-backend-dev` y el encargo (no suele hacer falta).

## 3. Cómo escribir un buen prompt

```
Qué: añadir un filtro por tipo en la Pokédex.
Dónde: Pokedex/ (pokedex.component) y el store de pokemon.
Cómo: un selector con los 18 tipos, como el de idioma en Ajustes. Persistir el filtro en la sesión.
Hecho cuando: al elegir "Fuego" solo salen Pokémon de fuego, y al quitarlo vuelven todos. Tests con snapshot.
Fuera de alcance: no tocar el backend ni el diseño de las tarjetas.
```

Lo que más ayuda, de más a menos:

1. **Dónde**: la pantalla o carpeta. Si sabes el archivo, ponlo con `@` (`@frontend/src/app/Shop/shop.component.ts`) y Claude lo lee sin buscar. Con `@`, solo archivos pequeños.
2. **Un ejemplo del repo a imitar** («como el diálogo de confirmación de la Caja»). Es lo que más sube la calidad.
3. **Criterio de hecho**: así se comprueba solo y hay menos idas y vueltas.
4. **Fuera de alcance**: evita que «mejore» otras cosas por su cuenta.
5. **Decisiones ya tomadas**: si vienen de Claude Docs, solo la parte relevante, no el documento entero.

Lo que gasta mucho sin dar mejores resultados:

- Peticiones vagas: «mejora la tienda», «revisa todo el proyecto».
- Pegar logs enteros: mejor «falla el test X en `npm run check`» y que lo ejecute él.
- Pedir que repita el código que ya ha escrito: míralo en el diff del IDE.
- Seguir en el chat de una tarea anterior.

## 4. Qué modo usar

| Situación | Qué haces | Ejemplo |
| --- | --- | --- |
| Cambio mínimo (texto, color, valor) | `/rapido` | `/rapido en la tienda, el botón "Comprar" debe decir "Añadir al carrito"` |
| Quieres programarlo tú | `/tarea` y `/pista` si te atascas | `/tarea Task-60` |
| Tarea normal de una sola parte | Prompt normal | El de la sección 3 |
| Tarea delicada o con varias opciones | **Shift+Tab** hasta «plan mode», prompt, revisas el plan y lo apruebas | Rediseño de la Caja |
| Tarea de frontend + backend | `/orquestar` + prompt completo | `/orquestar sistema de amigos: …` |
| Topic entero de Poke-project | `/bloques` + nombre del topic | `/bloques Amigos` |
| Revisar lo que has hecho tú | `/revisar` | — |

Los subagentes **no son gratis**: cada uno arranca de cero y gasta del mismo límite. Ahorran porque la conversación principal no se llena. Por eso `/orquestar` es solo para tareas grandes.

`/bloques` abre una sesión por bloque, a veces varias a la vez, y todas gastan del mismo límite. Lanza menos en paralelo si vas justo. Tú decides qué bloques se lanzan y fusionas cada PR.

El **modo plan** es lo que más protege la calidad: ves qué va a hacer antes de que toque nada y corriges cuando cuesta poco. Úsalo si la tarea toca más de un par de archivos o tiene alguna decisión.

## 5. Flujo de una tarea

1. **Diseña** en Claude Docs o Claude Design y cierra las decisiones allí. Pide allí el prompt (skill `poke-prompt`).
2. **Chat nuevo** en Claude Code (o `/clear`).
3. **Pega el prompt**. Agrupa tareas relacionadas en uno.
4. Si es mediana o grande, **revisa el plan** en modo plan.
5. **Deja que trabaje**. Si se va por mal camino, **Esc** en seguida y corrige. `/rewind` (o doble Esc) vuelve a un punto anterior.
6. **Al terminar** verifica y abre la PR solo. Revisa el diff y la PR en GitHub.
7. **Cambios sobre esa PR**: en el mismo chat. **Tarea nueva**: `/clear` o chat nuevo.

## 6. Barra de estado y comandos

```
Sonnet | ctx 45% | 5h 30% | semana 50% (ritmo 57%)
```

- **ctx**: lo que ocupa la conversación. Por encima del 70%: `/compact` si sigues con la misma tarea, `/clear` si ya acabó.
- **5h / semana**: tus límites del plan Pro. Salen tras la primera respuesta de cada sesión.
- **ritmo**: parte de la semana que ya ha pasado. Si «semana» lo supera en más de 10 puntos sale «⚠ vas rápido»: ese día, `/rapido`, `/tarea` y `/pista`.

Necesita Node y arrancar `claude` en la raíz del repo.

| Comando | Para qué |
| --- | --- |
| `/clear` | Empezar de cero. Gratis y lo que más ahorra |
| `/compact` | Resumir el chat y seguir con la misma tarea |
| `/context` | Ver qué ocupa el contexto |
| `/usage` | Consumo y recomendaciones; con `f` aplica las que puede. Una vez por semana |
| `/model` | Cambiar de modelo |
| `/effort low` | Menos razonamiento para tareas mecánicas |
| `/mcp` | Desactivar el MCP de Angular si no lo usas |

## 7. Hábitos que más ahorran

1. **Un chat por tarea** y `/clear` al cambiar. Cada mensaje reenvía toda la conversación.
2. **No retomes un chat enorme tras un descanso largo**: la caché caduca y el siguiente mensaje se cobra entero. Mejor `/clear` y un resumen de 3 líneas.
3. **Sonnet siempre**. Opus solo para arquitectura, configuración o un bug que Sonnet no saca; después, `/model sonnet`.
4. **Esfuerzo**: `/effort low` para lo mecánico, `medium` (por defecto) para lo normal; `high` o `max` solo para un bug difícil.
5. **Prompts concretos** y tareas relacionadas agrupadas.

## 8. Claude Docs y Claude Design

Comparten el mismo límite del plan Pro que Claude Code.

- Usa Docs y Design para pensar y diseñar, y pasa a Claude Code con un prompt ya decidido.
- Sincroniza el artefacto Poke-project solo cuando lo vayas a mirar.
- En Design, pide cambios concretos sobre una pantalla en vez de regenerar el lienzo entero.

## 9. Mantenimiento

- **Skill `mapa`**: al acabar una funcionalidad grande (pantalla nueva, dominio nuevo del backend), pide en el mismo chat «actualiza la skill mapa con lo nuevo».
- **`CLAUDE.md`**: si corriges a Claude dos veces en lo mismo, falta una regla. Pide que la añada en una línea al `CLAUDE.md` que toque (raíz, `frontend/` o `backend/`). El de la raíz, corto.
- **Cada semana**: `/usage`, por si algo (un MCP, un subagente) se lleva más de lo normal.
