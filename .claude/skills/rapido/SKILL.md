---
name: rapido
description: Cambio pequeño y concreto (texto, traducción, estilo, renombrar, ajustar un valor) con Haiku y poco razonamiento, para gastar lo mínimo.
argument-hint: el cambio exacto y, si lo sabes, el archivo
disable-model-invocation: true
model: haiku
effort: low
---

Cambio pedido: $ARGUMENTS

- Localiza el sitio con Grep (no explores el repo ni leas archivos enteros).
- Haz solo ese cambio, sin refactorizar nada más. Si es un texto, cámbialo en `i18n/es.json` y `i18n/en.json`.
- Si el cambio resulta ser más grande de lo que parece (varios archivos de lógica, tests nuevos, backend), para y dime que lo haga sin `/rapido`.
- Si es parte de una tarea con rama abierta, sigue en ella; si no, sigue el flujo de `CLAUDE.md`.
- Comprueba solo lo afectado (`npm run test:some -- --include=<spec del componente tocado>`) y responde en 1-3 líneas.
