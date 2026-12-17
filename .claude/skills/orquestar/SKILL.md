---
name: orquestar
description: Tarea grande que toca frontend y backend, repartida entre los subagentes frontend-dev y backend-dev.
argument-hint: descripción de la tarea
disable-model-invocation: true
---

Tarea: $ARGUMENTS

Coordina sin hacer tú el trabajo pesado. Pasos:

1. **Rama**: sigue el flujo de `CLAUDE.md` (rama `Task-N` desde `origin/dev`).
2. **Contexto mínimo**: usa la skill `mapa` y, si hace falta, el subagente `Explore` para localizar lo existente. No leas archivos enteros tú.
3. **Contrato**: escribe un plan corto (máximo ~20 líneas) con:
   - endpoints nuevos o cambiados (método, ruta, JSON de entrada y salida, errores),
   - migraciones,
   - pantallas, stores y servicios afectados.
   Si hay una decisión de producto abierta, pregúntamela antes de seguir.
4. **Backend primero**: lanza `backend-dev` con el contrato y los archivos de referencia.
5. **Frontend después**: lanza `frontend-dev` con el contrato y lo que devolvió `backend-dev`. Si las partes no dependen entre sí, lánzalos a la vez.
6. **Compilar**: lanza `verificador` para las dos partes (solo compila; los tests los pasa Muse en la PR). Si falla, devuelve el error concreto al subagente que corresponda (como mucho dos rondas; después, para y cuéntamelo).
7. **PR**: commit, push y PR a `dev` según `CLAUDE.md`.

Mensajes a los subagentes: cortos y concretos (qué hacer, contrato, archivos de referencia). No les pegues contenidos de archivos: que los lean ellos.

Respuesta final: enlace de la PR, 3-5 líneas de qué cambió y lo pendiente.
