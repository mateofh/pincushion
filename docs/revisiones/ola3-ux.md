# Revisión de UX, accesibilidad y móvil (Ola 3, stream ux)

## Qué se recorrió
Alice y dana (primer uso), en escritorio 1280×800, Pixel 7 y 390 px, con y sin JavaScript: Biblioteca (tarjetas, lista,
filtros, selección y barra de lote, colecciones, etiquetas), Buscar, Guardar (con error), Editar, Papelera, Bookmarklet
(instalación, prueba, página de prueba, popup de guardado), Ajustes, Entrar (vacío), 404 y primer uso. Además se
comprobaron la papelera por fila con HTMX y "Deshacer", el foco, Escape en filtros móviles y el solape de la barra de lote
con el último enlace y con el botón flotante. La suite e2e existente ya cubre axe, contraste, zoom 200 %, movimiento
reducido y teclado (`tests/e2e/a11y/`): sigue verde.

## Hallazgos
| # | Sev. | Hallazgo | Estado |
|---|---|---|---|
| 1 | Alta | La barra de lote fija tapaba el último enlace (escritorio: 701-784 px sobre un enlace que terminaba en 775; móvil: barra de 195 px sobre contenido). | Arreglado: `body[data-selecting]` reserva espacio abajo (`global.css`, `LibraryBulkBar.astro`). |
| 2 | Alta | Tras favorito, papelera por fila o lote con HTMX el foco caía en `<body>` (el siguiente Tab volvía a "Saltar al contenido"). | Arreglado en `src/scripts/app.ts`: vuelve al mismo botón o, si desaparece, al aviso (Deshacer queda a un Tab). |
| 3 | Media | En móvil, el botón flotante y la barra de lote apilados ocupaban ~270 px. | Arreglado: con selección el botón se oculta y la barra baja al borde; el selector de colección ocupa su fila ("Elige colección…" ya no se corta). |
| 4 | Media | Lista en móvil: el dominio se truncaba a 2 letras ("RE…") por la columna de acciones. | Arreglado: en ≤ 720 px las acciones van bajo el contenido (`BookmarkRow.astro`). |
| 5 | Baja | Guardar: el error de la URL aparecía 170 px debajo del campo, tras la ayuda. | Arreglado: error justo bajo el campo (`SaveForm.astro`). |
| 6 | Baja | Cabecera móvil (`src/layouts/App.astro`): el menú principal salta a una segunda línea alineado a la derecha, con hueco a la izquierda. | Fuera de mi propiedad. Propuesta: `.mainnav { margin-left: 0 }` en ≤ 720 px o reducir `gap` para que quepa junto al logotipo. |
| 7 | Baja | Entrar en móvil: la retícula de fondo termina a media pantalla. | Pendiente (estético). |
| 8 | Baja | El botón flotante "Guardar enlace" flota sobre los formularios largos (Editar). Hay 96 px de margen final, no tapa el botón de guardar. | Pendiente, sin cambio. |

## Pruebas
- Nuevas: `tests/e2e/biblioteca/ux-ola3.spec.ts` (7 pruebas; barra de lote, botón flotante, foco, lista móvil, error de URL).
- Instantáneas actualizadas a propósito (revisadas): `biblioteca-lista-390` y `buscar-resultados-390` en `tests/e2e/visual/`.
- `npx astro check`: 0 errores. Suite e2e completa (3 proyectos, puertos 4430/4431): 400 verdes tras actualizar las 2 instantáneas.

## Capturas (`docs/revisiones/capturas-ola3/`)
Escritorio: `escritorio-biblioteca`, `escritorio-buscar`, `escritorio-primer-uso`, `escritorio-lote-final-sin-tapar`.
Móvil: `movil-biblioteca-tarjetas`, `movil-lista-dominio-legible`, `movil-lote-final-sin-tapar`, `movil-papelera-aviso-deshacer`,
`movil-guardar-error-url-junto-al-campo`, `movil-bookmarklet`, `movil-primer-uso`.
Nota: las capturas son del estado ya corregido; las cifras de "antes" están en la tabla.
