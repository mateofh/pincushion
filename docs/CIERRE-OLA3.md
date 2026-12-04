# Cierre de la Ola 3 — integración y verificación

Fecha: 4-dic-2026. Estado: **Ola 3 cerrada en `main`, `npm test` en verde.**
Informes detallados de cada revisión en [`docs/revisiones/`](revisiones/).

## Qué quedó verde

`npm test` completo sobre `main` con todo integrado:

| Paso | Resultado |
|---|---|
| `astro check` | 0 errores, 0 avisos (2 *hints*: `z.string().url()` y `execCommand`, ver pendientes) |
| Vitest (unit + integración) | 35 archivos, 696 pruebas ✅ |
| `astro build` | ✅ |
| Playwright (escritorio, Pixel 7, sin JS) | 410 pruebas ✅ |

## 1. Rama `ola3/estabilizar` (terminada e integrada)

El WIP del 14-nov traía UX a medio hacer: papelera por fila con HTMX, barra de lote fija y solo con selección, `aria-busy`/aviso en fallos HTMX, Escape en filtros móviles, fragmento de búsqueda completo y lote que ignora ids ajenos. Al retomarla, `main` ya tenía **38 fallos e2e** y la rama, 39: casi todos eran pruebas desalineadas con la interfaz real.

- **Bug real arreglado:** el «Código de referencia» de los 404 por `Astro.rewrite` no coincidía con `X-Request-Id` (el middleware generaba otro id al re-ejecutarse). Ahora se conserva el id en el rewrite.
- **Accesibilidad:** el buscador global tiene nombre accesible (en `/buscar` había dos landmarks `search` sin distinguir).
- **Pruebas corregidas:**
  - Selectores ambiguos (`Editar «…»`, `Etiquetas añadidas`, `Ir a la Biblioteca`, «30 días»).
  - Barra de lote oculta sin selección: el error sin selección se prueba sin JS y forzando el envío.
  - CTA oculto en `/guardar` móvil y filtros solo en móvil.
  - El favicon anónimo da 303 a Entrar.
  - J3 ya no depende de la red externa.
  - Carreras en el doble envío y en el 403 (el «Obtener datos» por HTMX).
- **Capturas de referencia regeneradas:** las de Guardar eran del esqueleto de la Ola 0.

## 2. Las 4 revisiones (en paralelo, un worktree por agente)

| Revisión | Resultado | Informe |
|---|---|---|
| Seguridad | 1 alta, 3 medias y 4 bajas: todas arregladas (2 bajas, en archivos ajenos a su stream, las aplicó la sesión principal) | [ola3-seguridad.md](revisiones/ola3-seguridad.md) |
| UX / a11y / móvil | 5 hallazgos arreglados con pruebas y 11 capturas | [ola3-ux.md](revisiones/ola3-ux.md), [capturas](revisiones/capturas-ola3/) |
| Developer nuevo | De clon limpio a app corriendo en < 1 min; `npm test` OK desde el clon; 3 errores de docs corregidos | [ola3-devnuevo.md](revisiones/ola3-devnuevo.md) |
| Simplificación | −405/+160 líneas sin cambio de esquema; envoltorios de Ola 0 y helpers muertos fuera | [ola3-simplificacion.md](revisiones/ola3-simplificacion.md) |

### Lo que se arregló a raíz de las revisiones

- **Seguridad**
  - **Alta. Redirección abierta en `next`/`volver`.** `/.//evil.com` acababa en `//evil.com` porque se validaba antes de normalizar. Ahora se valida el resultado normalizado.
  - **POST con cuerpo no formulario** (p. ej. en `/entrar`): antes 500, ahora 400 con página legible.
  - **Tope de cuerpo:** 1 MB en el middleware (413, también chunked) y 2 MB de respaldo en el adaptador.
  - **`APP_SECRET`:** se rechaza el valor de ejemplo de `.env.example`.
  - **`Cross-Origin-Opener-Policy: same-origin`:** la página hostil pierde el control del popup del bookmarklet.
  - **`user:create`:** pide la contraseña sin eco (o la lee de stdin).
  - **Guarda SSRF:** bloquea además NAT64 local, `fec0::/10`, Teredo e IPv4 traducidas.
  - **Popup:** ya no da 500 si el enlace desaparece entre la comprobación y el guardado.
  - Revisado y correcto: el cambio «`Sec-Fetch-Site: same-origin` basta» no abre hueco (el CSRF se sigue exigiendo).
- **UX**
  - La barra de lote fija ya no tapa el último enlace.
  - El foco vuelve al botón (o al aviso con «Deshacer») tras acciones HTMX.
  - En móvil, el CTA flotante cede su sitio a la barra de lote.
  - El dominio se lee en la lista móvil.
  - El error de URL en Guardar aparece junto al campo.
- **Developer nuevo**
  - `npm run dev` ahora lee `PORT`/`HOST` de `.env` (`astro.config.mjs`).
  - `docs/operacion.md` decía que los scripts no leían `.env`, y sí lo leen.
  - Conteo de variables del README corregido.
- **Simplificación**
  - `docs/CONTRATOS.md` ya no menciona los esqueletos de Ola 0.

## 3. Pendiente (no bloquea; propuesta en cada informe)

- **Producto:**
  - `enqueueFetch` (en `CONTRATOS §1` y `jobs/queue.ts`) solo lo usan pruebas y no filtra por `userId`. Propuesta: quitarlo del contrato y del código.
  - El middleware rechaza todo POST que no sea un formulario: un endpoint JSON futuro necesitará una excepción explícita.
- **Limpieza menor** (detalle en `ola3-simplificacion.md`):
  - Código sin uso: `HttpError`, `rateLimitedPage`, `purgeSessions`/`purgeRateLimits`, y en `domain/authz.ts` `ownsResource`/`assertOwner`/`ownedOrNull` (borrarlos necesita revisión de `seguridad`).
  - Un servicio `getFavicon` en lugar del SQL en la página.
  - Un helper común para los endpoints `enlaces/[id]/*.ts`.
  - `SORT_KEYS` duplicado.
  - `z.url()` en `config.ts`.
- **UX baja:**
  - En móvil, el menú principal salta a una segunda línea alineada a la derecha (`src/layouts/App.astro`, `.mainnav`).
  - La retícula de fondo de Entrar acaba a media pantalla.
  - Opcional: una página `400.astro` con `ErrorPage` en lugar del HTML mínimo del middleware.
- **Sin verificar aquí:**
  - Construir la imagen Docker (no hay Docker en el entorno; el Dockerfile cuadra con el README por lectura).
  - `npx playwright install` en una máquina sin Chromium.
  - El bookmarklet en navegadores reales distintos de Chromium (ver `docs/pruebas-ux.md`).
- **Etapa visual** (portadas, commit «Paso 0 de la etapa visual»): fuera del alcance de esta ola, sin tocar. Sus claves `SCREENSHOTS`/`CHROMIUM_PATH` aún no las usa el código.
