---
description: Corregir solo lo que Muse ha señalado en una PR
argument-hint: número de PR o comentarios pegados
disable-model-invocation: true
---

Corrige lo que ha señalado Muse: $ARGUMENTS

1. Si es un número de PR, lee solo sus comentarios de revisión con `gh pr view <n> --comments` (sin el diff completo) y cambia a su rama `Task-N`. Si son comentarios pegados, sigue en la rama actual.
2. Abre solo los archivos y líneas señalados. No reexplores el repo ni toques nada más.
3. No escribas ni ejecutes tests (salvo que el comentario pida algo de un test concreto). Compila con el subagente `verificador`.
4. Commit y push a la misma rama y PR. Si un comentario es una decisión de producto o no lo ves claro, pregúntame en vez de decidir.

Respuesta: una línea por comentario (corregido / pendiente y por qué).
