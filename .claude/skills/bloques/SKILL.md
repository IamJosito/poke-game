---
name: bloques
description: Coordinar un topic de Poke-project por bloques, con una sesión en la nube y una PR por bloque, en paralelo cuando se puede. Usar con /bloques y el nombre del topic, o cuando pida hacer un topic por bloques, sus prompts por bloques o lanzar un bloque.
argument-hint: nombre del topic
---

Topic: $ARGUMENTS

Este chat solo coordina: no programes aquí ni uses subagentes para hacer los bloques. Si no hay nombre de topic, pregúntalo.

## 1. Leer

- El topic: tab con ese nombre en Poke-project, https://claude.ai/artifact/2YhmKHGi4EqhBEaT2rkpTk, con las herramientas de Claude Docs. Si es grande, guárdalo en disco y lee entero lo que no sean listas. Manda lo que el topic ya tenga decidido, también si trae sus propios bloques.
- Sus diseños y artefactos enlazados: comprueba que se pueden abrir.
- Lo que ya hay: PRs fusionadas y abiertas, skill `mapa` y otras sesiones en marcha que toquen lo mismo.

Si el topic no existe o no puedes leerlo, para y dilo.

## 2. Proponer los bloques

- Pregunta primero, en una lista corta, lo que esté sin decidir o sin aprobar. No escribas el prompt de un bloque que dependa de ello.
- Cada bloque es una PR que deja el juego funcionando. Si uno es demasiado grande para revisarlo bien, pártelo.
- Tabla: bloque, qué entra, de qué depende, con cuáles puede ir a la vez y estado.
- Dos bloques van a la vez solo si ninguno necesita al otro y no tocan los mismos archivos delicados (migraciones, motor de combate, `battle-director.ts`). Compartir textos, rutas o `mapa` no lo impide: el último en terminar integra `dev`. Como mucho tres a la vez, salvo que pida más.

## 3. Escribir los prompts

Solo los de los bloques que ya se pueden empezar; los demás, cuando les toque, con lo que haya quedado en `dev`. Usa el formato de la skill `poke-prompt` si está disponible (Qué, Dónde, Cómo, Contrato API, Hecho cuando, Fuera de alcance, Decide tú) y añade:

- Los enlaces al topic y a los diseños, con las secciones, pantallas o archivos exactos de ese bloque. En la nube no existe `docs/design/`. Si no puede leer alguno, que pare y avise.
- Qué bloques están ya en `dev`, qué debe reutilizar y qué otras sesiones están en marcha.
- Si hay migraciones, qué número le toca a cada bloque.
- Que trabaje en esa conversación, sin `frontend-dev` ni `backend-dev`, siguiendo `CLAUDE.md`, e integre `dev` antes de abrir la PR.
- Que avise a esta sesión (con su id) al abrir la PR, con lo que ha comprobado y lo que no.

Enséñame los prompts y pregunta qué bloques lanzo.

## 4. Lanzar

Solo los que yo diga. Una sesión por bloque con `create_session` (claude-code-remote): `source_url` del repo, `source_revision` `dev`, el modelo Opus más reciente salvo que pida otro, y título «<Topic> N/total: <bloque>». Si esa herramienta no está, dame los prompts para pegarlos en chats nuevos.

Al lanzar, dame el enlace a cada sesión, qué probaré a mano cuando llegue su PR y la tabla actualizada.

## 5. Seguir

- No consultes las sesiones en bucle: avisan ellas.
- Cuando un bloque abra su PR, revisa el diff y el CI y dime si puedo fusionarla, qué has revisado tú, qué ha probado su sesión y qué mirar a mano. El aviso de la sesión no basta.
- Las correcciones se las pides a la sesión del bloque con `send_message`; van a su misma PR.
- Las PR las fusiono yo, nunca tú. Cuando fusione una, pide a las que sigan abiertas y choquen que integren `dev`, y propón los bloques que quedan libres.
- No cambies el topic de Poke-project sin que lo pida.
