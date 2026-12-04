# Revisión "developer nuevo" (Ola 3)

Clon limpio de `main` (818d238), Node v22.23.5, siguiendo solo el README. Puertos propios (4440; e2e 4441/4442). Tiempo hasta la app corriendo (clon + `npm ci` + `.env` + migrar + seed + build + start + `/healthz` 200): **menos de 1 minuto** (`npm ci` 4 s, build 2 s). `npm test` completo: 2 min 40 s.

## Pasos y resultado

| Paso | Resultado |
|---|---|
| Requisito Node 22.23.4+ | ✅ (v22.23.5) |
| `npm ci` | ✅ 328 paquetes, sin red problemática |
| `cp .env.example .env` + secreto propio | ✅ (`.env` lo leen todos los scripts) |
| `db:migrate`, `db:seed`, `user:create` | ✅ credenciales demo impresas = README |
| `npm run build` + `npm start` + `/healthz` | ✅ 200, `status: ok` |
| Login alice (POST con `Origin`), Biblioteca, `/buscar?q=masa`, `/guardar` (POST con CSRF), `/bookmarklet`, `/bookmarklet/prueba`, `/ajustes` | ✅ por `curl` (200/303; "masa madre" aparece; guardar crea el enlace) |
| Aislamiento: bob en `/enlaces/8` | ✅ 404 |
| `npm run dev` con `PORT` solo en `.env` | ⚠️ escucha en 4321, no en el `PORT` del `.env`; con `APP_ORIGIN` en otro puerto el login da 403 |
| `PORT=4440 npm run dev` | ✅ |
| `NODE_ENV=production db:migrate` y `npm start` | ✅ |
| `db:backup` (por defecto, `--out`, `--keep`) | ✅ |
| `jobs:once` | ✅ |
| `db:restore` con la app activa | ✅ se niega (WAL reciente); sin actividad restaura y guarda `pre-restore-*` |
| `npm test` (check + 673 unitarias + 390 e2e) | ✅ sin ejecutar `npx playwright install` (no lo permite el entorno) |
| Dockerfile vs README | ⚠️ coherente por lectura (Node 22.23.4, `/data`, HEALTHCHECK, migrar y arrancar; los `COPY` cubren los imports de `scripts/` y `server/`); **imagen no construida** (sin Docker) |
| Bookmarklet en navegador real | ❌ no verificado (solo el HTML/código de la página y `prueba`) |

## Problemas encontrados

1. README: `npm run dev` ignora `PORT` de `.env` (lo lee `astro.config.mjs` antes de cargar `.env`). **Corregido en docs.**
2. `docs/operacion.md` afirmaba que `db:backup`, `db:restore` y `jobs:once` no leen `.env`; sí lo leen (comprobado: usaron `DATABASE_PATH` del `.env`). **Corregido.**
3. README decía "las 14 variables" de `.env.example`, que ya tiene 16 (`SCREENSHOTS`, `CHROMIUM_PATH`). **Corregido** sin documentar la etapa visual.
4. README: `npx playwright install chromium` no se pudo probar; se aclaró en Pruebas.

## Pendiente en código (no editado)

- `.env.example` línea `APP_SECRET=cambia-esto-por-un-secreto-largo-de-al-menos-32-caracteres` tiene 58 caracteres, así que supera la validación (`src/server/config.ts`, esquema de `APP_SECRET`) y alguien que no lo cambie arranca con un secreto público. Propuesta: rechazar ese valor literal (al menos con `NODE_ENV=production`) o acortar el placeholder a menos de 32 caracteres para forzar el cambio.
- `astro.config.mjs` (línea de `server:`): leer `.env` antes de `defineConfig` (`process.loadEnvFile('.env')` en un try/catch) para que `npm run dev` respete `PORT` y `HOST` de `.env`.
- Docker con `SCREENSHOTS=on` (por defecto) y sin Chromium en la imagen: no verificado qué ocurre; si falla, fijar `SCREENSHOTS=off` en el `Dockerfile`.

> Nota de cierre (sesión principal): `astro.config.mjs` ya carga `.env` (`npm run dev` respeta `PORT`/`HOST`) y la config rechaza el `APP_SECRET` de ejemplo. Ver [CIERRE-OLA3.md](../CIERRE-OLA3.md).
