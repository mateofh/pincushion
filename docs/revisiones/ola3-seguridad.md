# Revisión de seguridad — Ola 3

Base: `main` 818d238. Rama: `ola3/seguridad`.

## Qué se revisó
Middleware (denegar por defecto, origen, CSRF incl. `X-CSRF-Token` de HTMX), sesiones y cookies (flags, `__Host-`, expiración absoluta/inactividad, rotación al entrar, salir, cerrar todas, cambio de contraseña), login y rate limits, token del bookmarklet (HKDF+HMAC, solo id en DB, rotación, `safeEqual`, logs), `/bookmarklet/guardar` sin sesión, autorización 404 en endpoints y páginas (lote, favorito, papelera, restaurar, eliminar, colecciones, etiquetas, favicons, popup), guarda SSRF (`src/server/adapters/**`, solo lectura), `next`/`volver`, `set:html`, CSP y cabeceras, `Cache-Control`, logs, `user:create` y `config.ts`.

**Commit "Sec-Fetch-Site same-origin basta"**: no abre hueco. `Sec-Fetch-Site` lo fija el navegador respecto al origen real de la petición; otro sitio (incluido un subdominio o otro puerto: `same-site`) no puede obtener `same-origin`, y el token CSRF se sigue exigiendo. Sin la cabecera (navegador antiguo) decide `Origin` contra `APP_ORIGIN`.

## Hallazgos
| # | Sev. | Hallazgo | Estado |
|---|---|---|---|
| 1 | Alta | Redirección abierta: `safeReturnPath` validaba antes de normalizar; `/entrar?next=/.//evil.com` (o `/a/..//evil.com`, `/%2e//…`) redirigía a `//evil.com` tras entrar. También en `volver`. | Arreglado (e1f4363), unit + e2e N7 |
| 2 | Media | POST con cuerpo no-formulario o multipart corrupto → `formData()` lanzaba → 500 (`/entrar` sin sesión; endpoints con sesión vía `X-CSRF-Token`). | Arreglado (e1f4363): middleware → 400 con página humana; endpoints/`/entrar`/bookmarklet no lanzan |
| 3 | Media | Sin tope de cuerpo: `bodySizeLimit` del adaptador es 1 GB; un POST anónimo enorme (o chunked) se cargaba entero en memoria. | Arreglado en middleware (e1f4363): 1 MB, también chunked → 413. Falta la 2.ª capa en `astro.config.mjs` (abajo) |
| 4 | Media | `APP_SECRET` de `.env.example` (público) pasaba la validación. | Arreglado (299b8e5): rechazado en todos los entornos |
| 5 | Baja | Sin `Cross-Origin-Opener-Policy`: la página hostil donde se pulsa el bookmarklet conserva el handle del popup (navegarlo, sondearlo). | Arreglado (a0a6507), e2e |
| 6 | Baja | `user:create --password` deja la contraseña en el historial y en `ps`. | Arreglado (12dc950): prompt sin eco o stdin; `--password` avisa |
| 7 | Baja | SSRF: no se bloquean `64:ff9b:1::/48` (NAT64 local), `fec0::/10`, Teredo `2001::/32` ni `::ffff:0:0:0/96` (SIIT). Explotable solo con NAT64/rutas locales. | Pendiente (fuera de mi propiedad) |
| 8 | Baja | `bookmarklet/guardado/[id].astro:35` consume el cuerpo y luego puede hacer `Astro.rewrite('/404')` (carrera: enlace borrado entre la comprobación y `update`) → Astro lanza `RewriteWithBodyUsed` → 500. | Pendiente (fuera de mi propiedad) |

Sin hallazgos: cookies `HttpOnly`/`Lax`/`Secure`+`__Host-` por esquema de `APP_ORIGIN`; sesión por sha256, rotada al entrar y revocada al salir; CSRF en todo método mutante con sesión; token del bookmarklet derivado y comparado en tiempo constante, rate limit por IP (inválidos) y por token, respuestas sin datos y sin restaurar de la papelera; autorización por `userId` con 404 en todos los recursos; fetcher con IP fijada, redirecciones revalidadas, timeouts y topes (bombas gzip/br); `set:html` solo en el resaltado escapado; CSP sin inline; `no-store` en `/entrar`, `/ajustes`, `/bookmarklet*`; logs sin cuerpos, tokens ni query strings.

## Pendiente (propuesta para su dueño)
- **Principal** — `astro.config.mjs`: `adapter: node({ mode: 'middleware', bodySizeLimit: 1024 * 1024 })` (defensa en profundidad para #3). Opcional: `src/pages/400.astro` con `ErrorPage` y que el middleware haga rewrite a ella en vez del HTML mínimo de `badBodyResponse`.
- **Integraciones** — `src/server/adapters/ssrf.ts` `V6_BLOCKED`: añadir `['64:ff9b:1::', 48]`, `['fec0::', 10]`, `['2001::', 32]`, `['::ffff:0:0:0', 96]`. Prueba en `tests/unit/adapters/ssrf.test.ts`: `isBlockedAddress` es `true` para `64:ff9b:1::7f00:1`, `fec0::1`, `2001:0:4136:e378:8000:63bf:80ff:fffe` y `::ffff:0:7f00:1` (hoy `false`).
- **Guardar** — `src/pages/bookmarklet/guardado/[id].astro:35`: `Astro.request.clone().formData()` (o responder 404 con `new Response`).
- **Docs** — README (§ uso y Docker): `user:create` ya no necesita `--password`; pide la contraseña sin eco o la lee de stdin.
- Informativo: `/healthz` (pública) expone conteos agregados de la cola; aceptado por contrato.

> Nota de cierre (sesión principal): los pendientes de SSRF, popup `guardado/[id]`, `bodySizeLimit` del adaptador (2 MB) y la documentación de `user:create` se aplicaron en `main`. Ver [CIERRE-OLA3.md](../CIERRE-OLA3.md).
