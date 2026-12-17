---
description: Revisión rápida del diff sin ejecutar nada (la revisión completa y los tests los hace Muse)
disable-model-invocation: true
---

Revisa los cambios de mi rama respecto a `origin/dev`, incluidos los no confirmados.

1. Mira primero `git diff --stat origin/dev` y luego solo el diff de los archivos con lógica (no snapshots ni JSON grandes).
2. Señala fallos primero y mejoras después, con archivo y línea.
3. Comprueba que no hay secretos. No ejecutes tests ni revises los tests.

No edites archivos.
