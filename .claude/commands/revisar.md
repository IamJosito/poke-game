---
description: Revisar mis cambios antes de abrir la PR
disable-model-invocation: true
---

Revisa los cambios de mi rama respecto a `origin/dev`, incluidos los no confirmados.

1. Mira primero `git diff --stat origin/dev` y luego solo el diff de los archivos con lógica (no snapshots ni JSON grandes).
2. Lanza el subagente `verificador` para las partes con cambios.
3. Señala fallos primero y mejoras después, con archivo y línea.
4. Comprueba que hay tests de lo nuevo y que no hay secretos.

No edites archivos.
