// Utilidades HTTP compartidas por páginas y middleware: flash firmado, redirecciones seguras, errores.
import type { AstroCookies } from 'astro';
import { hmac, safeEqual, subkey } from './crypto.ts';
import type { Config } from './config.ts';

export type FlashKind = 'success' | 'error' | 'info';
export interface Flash {
  kind: FlashKind;
  message: string;
  /** Acción opcional mostrada junto al mensaje (p. ej. Deshacer). */
  action?: { label: string; href?: string; post?: string; fields?: Record<string, string> };
}

export function cookieName(config: Config, base: string): string {
  return config.secureCookies ? `__Host-${base}` : base;
}

function cookieOpts(config: Config, maxAge: number) {
  return { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: config.secureCookies, maxAge };
}

export function setFlash(cookies: AstroCookies, config: Config, flash: Flash): void {
  const body = Buffer.from(JSON.stringify(flash)).toString('base64url');
  const sig = hmac(subkey(config.APP_SECRET, 'flash'), body);
  cookies.set(cookieName(config, 'pc_flash'), `${body}.${sig}`, cookieOpts(config, 60));
}

export function takeFlash(cookies: AstroCookies, config: Config): Flash | null {
  const name = cookieName(config, 'pc_flash');
  const raw = cookies.get(name)?.value;
  if (!raw) return null;
  cookies.delete(name, { path: '/', secure: config.secureCookies, httpOnly: true, sameSite: 'lax' });
  const [body, sig] = raw.split('.');
  if (!body || !sig || !safeEqual(sig, hmac(subkey(config.APP_SECRET, 'flash'), body))) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Flash;
  } catch {
    return null;
  }
}

/**
 * Devuelve una ruta interna segura o el fallback. Rechaza esquemas, //host, \ y caracteres de control.
 * El resultado se comprueba DESPUÉS de normalizar: `/.//evil.com` o `/a/..//evil.com` se normalizan a
 * `//evil.com`, que el navegador interpretaría como otro host (redirección abierta).
 */
export function safeReturnPath(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 1000) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  try {
    const base = 'http://pincushion.invalid';
    const u = new URL(value, base);
    if (u.origin !== base) return fallback;
    const out = u.pathname + u.search + u.hash;
    if (!out.startsWith('/') || out.startsWith('//') || out.startsWith('/\\')) return fallback;
    // Lo que se devuelve debe seguir resolviendo al mismo origen al volver a interpretarlo.
    if (new URL(out, base).origin !== base) return fallback;
    return out;
  } catch {
    return fallback;
  }
}

/** 303 See Other: el navegador hace GET al destino (patrón PRG). */
export function seeOther(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location } });
}

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function formString(form: FormData, key: string, max = 10_000): string {
  const v = form.get(key);
  return typeof v === 'string' ? v.slice(0, max) : '';
}

// ---------- cuerpos de formulario ----------

/** Tope del cuerpo de cualquier petición mutante: la app solo recibe formularios de texto pequeños. */
export const FORM_BODY_MAX_BYTES = 1024 * 1024;

const FORM_TYPE = /^\s*(application\/x-www-form-urlencoded|multipart\/form-data)\s*(;|$)/i;

export type FormBodyResult =
  | { ok: true; form: FormData }
  | { ok: false; status: 400 | 413; reason: 'type' | 'parse' | 'too_large' };

/**
 * Lee el cuerpo como formulario sin consumir la petición original (lee un clon), con tope de bytes también
 * para cuerpos sin Content-Length (chunked). Nunca lanza: un cuerpo ilegible es `parse`, uno enorme `too_large`.
 */
export async function readFormBody(request: Request, max = FORM_BODY_MAX_BYTES): Promise<FormBodyResult> {
  const type = request.headers.get('content-type') ?? '';
  if (!FORM_TYPE.test(type)) return { ok: false, status: 400, reason: 'type' };
  const declared = request.headers.get('content-length');
  if (declared !== null && !(Number(declared) <= max)) return { ok: false, status: 413, reason: 'too_large' };
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    const body = request.clone().body;
    if (body) {
      const reader = body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > max) {
          // Sin await: en una rama de tee() la cancelación no se resuelve hasta que se cancela también la otra.
          reader.cancel().catch(() => {});
          return { ok: false, status: 413, reason: 'too_large' };
        }
        chunks.push(value);
      }
    }
    const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': type } }).formData();
    return { ok: true, form };
  } catch {
    return { ok: false, status: 400, reason: 'parse' };
  }
}

/** `request.formData()` que no lanza: null si el cuerpo no es un formulario válido. */
export async function formDataOrNull(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

/**
 * Respuesta controlada (HTML mínimo, sin estilos inline) para un cuerpo de petición que no se puede leer.
 * Nunca un 500 ni un volcado: mensaje humano, código de referencia y salida.
 */
export function badBodyResponse(status: 400 | 413, requestId: string): Response {
  const title = status === 413 ? 'El envío es demasiado grande' : 'No pudimos leer el formulario';
  const ref = /^[A-Za-z0-9-]{1,64}$/.test(requestId) ? requestId : '';
  const html = [
    '<!doctype html>',
    '<html lang="es">',
    '<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${title} · Pincushion</title></head>`,
    '<body><main>',
    `<h1>${title}</h1>`,
    '<p>Vuelve atrás, recarga la página e inténtalo de nuevo.</p>',
    ref ? `<p>Código de referencia: <code>${ref}</code></p>` : '',
    '<p><a href="/">Ir a la Biblioteca</a></p>',
    '</main></body></html>',
  ].join('');
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
