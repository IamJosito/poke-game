# Cómo usar Claude Code en este repo (plan Pro)

Guía corta para que el límite semanal llegue a fin de semana. Claude Code no lee este archivo salvo que se lo pidas.

## Qué hay configurado

| Pieza | Dónde | Para qué |
| --- | --- | --- |
| Instrucciones generales | `CLAUDE.md` | Flujo de tareas y reglas de ahorro. Corto a propósito: se envía en cada mensaje |
| Instrucciones de frontend y backend | `frontend/CLAUDE.md`, `backend/CLAUDE.md` | Solo se cargan cuando Claude toca archivos de esa parte |
| Modelo por defecto | `.claude/settings.json` | Sonnet |
| Barra de estado | `.claude/statusline.mjs` | Contexto usado, límite de 5 h, límite semanal y si vas por encima del ritmo de la semana |
| Lecturas bloqueadas | `.claude/settings.json` | `package-lock.json`, `node_modules`, `dist`, `build`, fuentes... |
| Subagente `Explore` | `.claude/agents/Explore.md` | Sustituye al integrado (que usa Opus con suscripción) por Sonnet con esfuerzo bajo |
| Subagente `verificador` | `.claude/agents/verificador.md` | Ejecuta check/tests en Haiku y devuelve solo los fallos |
| Subagentes `frontend-dev` y `backend-dev` | `.claude/agents/` | Sonnet, cada uno solo en su carpeta. Solo para tareas que tocan las dos partes |
| Skill `mapa` | `.claude/skills/mapa/` | Dónde está cada cosa, para no explorar el repo en cada chat |
| `/orquestar` | `.claude/skills/orquestar/` | Tarea grande de frontend + backend con los subagentes |
| `/rapido` | `.claude/skills/rapido/` | Cambio pequeño con Haiku y poco razonamiento |
| `/tarea`, `/pista`, `/revisar` | `.claude/commands/` | Planificar sin código, pedir pista, revisar antes de la PR |

## Qué modo usar

| Lo que quieres | Cómo | Gasto |
| --- | --- | --- |
| Cambiar un texto, un color, un valor | `/rapido el botón X debe decir Y` | Muy bajo |
| Entender algo o atascado | `/pista ...` | Bajo |
| Planificar una tarea para hacerla tú | `/tarea Task-N` | Bajo |
| Tarea de una sola parte (solo front o solo back) | Prompt normal; si es delicada, antes Shift+Tab para modo plan | Medio |
| Tarea que toca front y back | `/orquestar ...` | Alto: úsalo para tareas que valgan la pena |
| Revisar antes de la PR | `/revisar` | Bajo-medio |

Los subagentes **no son gratis**: cada uno arranca de cero y gasta del mismo límite. Ahorran porque la conversación principal no se llena, no porque trabajen gratis. Por eso `/orquestar` es solo para tareas grandes.

## Hábitos que más ahorran

1. **Un chat por tarea** y `/clear` al cambiar de tarea. Cada mensaje reenvía toda la conversación: un chat de 3 horas es lo que más consume.
2. **No retomes un chat enorme tras un descanso largo**: la caché caduca y el siguiente mensaje se cobra entero. Mejor `/clear` y un resumen de 3 líneas.
3. **Mira la barra de estado**: si `ctx` pasa del 70%, `/compact` (o `/clear` si la tarea terminó). Si aparece "vas rápido", baja a `/rapido` y `/tarea` el resto del día.
4. **Sonnet siempre**. Opus solo si Sonnet se atasca en algo de diseño, y vuelve con `/model sonnet` en cuanto acabe.
5. **Esfuerzo**: `/effort low` para tareas mecánicas; deja `medium` (el valor por defecto) para lo normal. No uses `high` o `max` salvo para un bug difícil.
6. **Prompts concretos**: "en `Shop/shop.component.ts` añade X" gasta mucho menos que "mejora la tienda".
7. **Agrupa tareas pequeñas** en un mismo prompt en vez de muchos chats sueltos (ya lo haces).
8. **MCP de Angular**: si no lo estás usando, desactívalo con `/mcp`.
9. **Revisa cada semana con `/usage`**: muestra qué se lleva el consumo (skills, subagentes, MCP) y recomendaciones; con `f` aplica las que pueda.

## Claude Docs y Claude Design

El chat de claude.ai (Docs, Design) y Claude Code comparten el mismo límite del plan Pro. Para que no se coman la semana:

- Usa Docs/Design para pensar y diseñar, y pasa a Claude Code con un prompt ya decidido (agrupado, con los archivos concretos).
- Sincroniza el artefacto Poke-project solo cuando lo vayas a mirar, no tras cada tarea.
- En Design, pide cambios concretos sobre una pantalla en vez de regenerar el lienzo entero.

## Barra de estado

Necesita Node (ya lo tienes para el frontend) y arrancar `claude` en la raíz del repo. Ejemplo:

```
Sonnet | ctx 32% | 5h 12% | semana 40% (ritmo 57%)
```

"ritmo" es la parte de la semana que ya ha pasado: si el uso semanal está más de 10 puntos por encima, aparece "⚠ vas rápido". Los datos de límites salen tras la primera respuesta de cada sesión.
