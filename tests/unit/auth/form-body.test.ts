// Lectura de cuerpos de formulario: tipo, tope de tamaño (también sin Content-Length) y errores controlados.
import { describe, expect, it } from 'vitest';
import { badBodyResponse, formDataOrNull, FORM_BODY_MAX_BYTES, readFormBody } from '../../../src/server/http.ts';

const post = (body: BodyInit | null, headers: Record<string, string>) =>
  new Request('http://app.test/entrar', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);

function streamOf(total: number, chunk = 64 * 1024): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(c) {
      if (sent >= total) return c.close();
      const n = Math.min(chunk, total - sent);
      sent += n;
      c.enqueue(new Uint8Array(n).fill(0x61));
    },
  });
}

describe('readFormBody', () => {
  it('lee un formulario urlencoded sin consumir la petición original', async () => {
    const req = post('email=a%40b.c&password=x', { 'content-type': 'application/x-www-form-urlencoded' });
    const r = await readFormBody(req);
    expect(r.ok && r.form.get('email')).toBe('a@b.c');
    expect(req.bodyUsed).toBe(false);
    expect((await req.formData()).get('password')).toBe('x');
  });

  it('lee multipart válido', async () => {
    const fd = new FormData();
    fd.set('_csrf', 'abc');
    const enc = new Response(fd);
    const req = post(await enc.arrayBuffer(), { 'content-type': enc.headers.get('content-type')! });
    const r = await readFormBody(req);
    expect(r.ok && r.form.get('_csrf')).toBe('abc');
  });

  it.each([
    ['application/json', '{"email":"x"}'],
    ['text/plain', 'email=x'],
    ['', 'email=x'],
  ])('rechaza el tipo %j con 400', async (type, body) => {
    const r = await readFormBody(post(body, type ? { 'content-type': type } : {}));
    expect(r).toEqual({ ok: false, status: 400, reason: 'type' });
  });

  it('multipart corrupto → 400 parse (antes: excepción y 500)', async () => {
    const req = post('--límite\r\ncontent-disposition: form-data; name="email"\r\n\r\ncorrupto sin cierre', {
      'content-type': 'multipart/form-data; boundary=otro-limite',
    });
    await expect(formDataOrNull(req.clone())).resolves.toBeNull();
    expect(await readFormBody(req)).toEqual({ ok: false, status: 400, reason: 'parse' });
  });

  it('Content-Length declarado por encima del tope → 413 sin leer', async () => {
    const req = post('a=1', { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(FORM_BODY_MAX_BYTES + 1) });
    expect(await readFormBody(req)).toEqual({ ok: false, status: 413, reason: 'too_large' });
  });

  it('cuerpo en streaming (sin Content-Length) por encima del tope → 413', async () => {
    const req = post(streamOf(FORM_BODY_MAX_BYTES + 10), { 'content-type': 'application/x-www-form-urlencoded' });
    expect(await readFormBody(req)).toEqual({ ok: false, status: 413, reason: 'too_large' });
  });

  it('cuerpo en streaming dentro del tope → se lee', async () => {
    const req = post(streamOf(1000), { 'content-type': 'application/x-www-form-urlencoded' });
    const r = await readFormBody(req);
    expect(r.ok && (r.form.keys().next().value as string).length).toBe(1000);
  });
});

describe('badBodyResponse', () => {
  it('HTML humano con referencia, sin volcado y sin inyección por el request id', async () => {
    const ok = badBodyResponse(400, 'abc-123-def');
    expect(ok.status).toBe(400);
    expect(ok.headers.get('content-type')).toContain('text/html');
    const html = await ok.text();
    expect(html).toContain('No pudimos leer el formulario');
    expect(html).toContain('<code>abc-123-def</code>');
    expect(html).not.toMatch(/style=|<script/);
    const evil = await badBodyResponse(413, '<script>x</script>').text();
    expect(evil).toContain('demasiado grande');
    expect(evil).not.toContain('<script>');
  });
});
