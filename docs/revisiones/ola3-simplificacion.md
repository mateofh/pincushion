# Ola 3 · Revisión de simplificación

Base: `main` 818d238. Rama: `ola3/simplificacion`. Sin cambios de esquema ni de comportamiento visible.

## Qué se revisó
Todos los exports de `src/domain`, `src/server` y `scripts`: dónde se usan (producción, pruebas o nadie), duplicados entre capas, comentarios obsoletos y helpers de pruebas en `tests/unit` y `tests/integration`.

## Qué se simplificó (28 archivos, +160 / −405 líneas)
- **7ef5ee0** Fuera los envoltorios de Ola 0 de `services/bookmarks.ts` (`saveBookmark`, `listBookmarks`, `searchBookmarks`, `Legacy*`); `skeleton.test.ts` y `search.test.ts` usan la API actual. `searchRaw`/`RawSearchHit`/`SearchServiceImpl` se pliegan en `search`. `clampLimit`, `PAGE_SIZE` y `MAX_PAGE_SIZE` pasan a `domain/bookmark-rules.ts` (antes había dos copias). `astro check` ya no avisa de `@deprecated` en código nuestro.
- **58bf001** Una sola definición de cada regla: `LIMITS` en la cola y en el extractor (antes 300/1000/8000 copiados), `DAY_MS`/`TRASH_RETENTION_MS` de `dates.ts` en el worker, `isRetryableHttpStatus` en el fetcher, `jitterFrom` en la cola. Fuera `leaseExpiredState` (decía `'lease_expired'` con espera, pero la cola marca `'timeout'` sin espera), `isDue`/`leaseUntil` (copiaban el SQL de `claimDue`), `isFetchStatus` y `FETCH_TRANSITIONS`/`canTransition`, que nada aplicaba (la tabla queda como especificación dentro de la prueba).
- **a227cb6** Quitados los helpers que solo usaban sus pruebas: `truncateText`, `listTimeZones`, `isTrashExpired`, `queryTerms`, `mergeTags`, y `setApp`, que no usaba nadie. `extractFromHtml` pasa a ser un helper de la prueba. `withField()` en `domain/errors.ts` sustituye tres copias del try/catch que reetiqueta un `ValidationError`. `scripts/migrate.ts` usa `fileTimestamp`/`sqlString`.
- **7f69279** El seed crea colecciones y etiquetas con `ensureCollection`/`ensureTags`. `toPage()` reúne la paginación que `list` y `listTrash` copiaban.
- **88dbc90** `tests/integration/jobs/_data.ts` usa `normalizeUrl`/`domainOf` en vez de una copia aproximada; el comentario "los servicios son de otro stream" estaba obsoleto.
- Commit final: `worker.ts` deja de reexportar `claimOne`, `reclaimExpiredLeases` y tipos que nadie importaba.

Única diferencia observable: el fetcher deja de reintentar estados HTTP 600–999 (no son estándar; `isRetryableHttpStatus` acota los 5xx a ≤ 599).

## Pendiente fuera de mi propiedad (propuestas)
| Archivo | Hallazgo | Propuesta |
|---|---|---|
| `docs/CONTRATOS.md:11` | Menciona los esqueletos de Ola 0 ya retirados | Borrar la línea |
| `docs/CONTRATOS.md` §1 y `src/server/jobs/queue.ts` `enqueueFetch` | Solo lo usan pruebas; no filtra por `userId`. El "Reintentar" real es `bookmarkService.requestRefetch` | Quitarlo del contrato y del código (lo hago yo si se acepta) |
| `src/server/contracts.ts:5` | `FetchStatus` repetido en `domain/fetch-state.ts` | `export type { FetchStatus } from '../domain/fetch-state.ts'` |
| `src/server/http.ts:61` | `HttpError` sin uso | Borrar |
| `src/server/security/rate-limit.ts:111` | `rateLimitedPage` sin uso (las páginas ponen el 429 a mano) | Borrar, o usarlo en las 4 páginas |
| `src/server/security/rate-limit.ts:44`, `src/server/auth/sessions.ts:89` | `purgeRateLimits` (solo en pruebas) y `purgeSessions` (sin uso) repiten los DELETE de `runMaintenance` con otras ventanas | Que `runMaintenance` los llame (revisión de `seguridad`), o borrarlos |
| `src/domain/authz.ts` | `ownsResource`/`assertOwner`/`ownedOrNull` (y por tanto `NotFoundError`) solo los usan pruebas | Borrarlos con revisión de `seguridad` (no los toqué porque son permisos) |
| `src/pages/favicons/[domain].ts:3` | "no existe aún un servicio de favicons": SQL directo en la página | `getFavicon(db, userId, domain)` en `src/server/repos/` (lo hago yo) y la página lo usa |
| `src/pages/enlaces/[id]/{papelera,restaurar,reintentar,favorito}.ts` | Mismo prólogo: `parseId` + `formData` + `volver` + 404 | Helper `readAction(ctx)` en `src/server/http.ts` |
| `src/components/library/library-url.ts:6` | `SORT_KEYS` repite las claves de `SORTS` del servicio | Exportar las claves desde el dominio o desde `contracts.ts` |
| `src/server/config.ts:7` | `z.string().url()` está deprecado en Zod 4 (aviso de `astro check`) | `z.url()` |
| `src/styles/global.css:173` | Comentario "Design system (Ola 1)" | Quitar la referencia a la ola |

## Qué decidí NO simplificar
- `src/server/adapters/ssrf.ts`: es la guarda SSRF y la lleva `seguridad`.
- La etapa visual (`BookmarkCover`, `Screenshotter`, `COVERS_*`, `0002_covers.sql`), por indicación expresa.
- El `truncate` de `bookmarks.ts` cuenta unidades UTF-16 y `truncateText` contaba caracteres. Unificarlos cambiaría cuánto texto con emojis se guarda, así que borré la copia sin uso.
- `raceSignal` (cola) y `raceAbort` (fetcher): uno resuelve con un centinela y el otro rechaza. No son el mismo helper.
- Las pruebas de la cola siguen insertando con SQL: necesitan estados de fetch y leases que ningún servicio expone.
- `bulk()` mantiene su `default: return 0` defensivo y `purge`/`emptyTrash` su transacción (el DELETE en cascada borra varias filas).
- `fail()` repetido en 3 scripts (4 líneas cada uno): no compensa un módulo nuevo.
- `document.execCommand` en `src/scripts/bookmarklet-copy.ts` es el fallback de copiado: el aviso se queda.
