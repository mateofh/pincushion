// Cuerpos de petición: un POST que no es un formulario válido, o demasiado grande, es un error controlado
// (400/413 con página humana), nunca un 500. Incluye cuerpos sin Content-Length (chunked).
import http from 'node:http';
import { test, expect, APP_URL } from '../fixtures/test.ts';

function expectPaginaHumana(html: string) {
  expect(html).not.toMatch(/at .*\.(ts|mjs|js):\d+|node_modules|Error:|Failed to parse/);
  expect(html).toContain('Código de referencia');
  expect(html).toContain('Ir a la Biblioteca');
}

test('POST /entrar con JSON o multipart corrupto → 400 controlado, no 500', async ({ page }) => {
  const json = await page.request.post('/entrar', {
    data: JSON.stringify({ email: 'x@example.com', password: 'x' }),
    headers: { 'Content-Type': 'application/json' },
    maxRedirects: 0,
  });
  expect(json.status()).toBe(400);
  expect(json.headers()['cache-control']).toBe('no-store');
  const jsonHtml = await json.text();
  expectPaginaHumana(jsonHtml);
  expect(jsonHtml).toContain(json.headers()['x-request-id']);

  const multipart = await page.request.post('/entrar', {
    data: '--límite\r\ncontent-disposition: form-data; name="email"\r\n\r\ncorrupto sin cierre',
    headers: { 'content-type': 'multipart/form-data; boundary=otro-limite' },
    maxRedirects: 0,
  });
  expect(multipart.status()).toBe(400);
  expectPaginaHumana(await multipart.text());

  const vacio = await page.request.post('/entrar', { maxRedirects: 0 });
  expect(vacio.status()).toBe(400);
});

test('con sesión y X-CSRF-Token válido, un cuerpo que no es formulario → 400 (antes 500 en el endpoint)', async ({ signedIn: page }) => {
  const csrf = await page.locator('meta[name="csrf-token"]').getAttribute('content');
  for (const path of ['/enlaces/1/favorito', '/enlaces/lote', '/guardar', '/ajustes', '/bookmarklet/guardar']) {
    const res = await page.request.post(path, {
      data: '{"value":"1"}',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf! },
      maxRedirects: 0,
    });
    expect(res.status(), path).toBe(400);
  }
});

test('un formulario de más de 1 MB → 413 sin procesarlo', async ({ page }) => {
  const res = await page.request.post('/entrar', {
    form: { email: 'x@example.com', password: 'x', relleno: 'a'.repeat(1024 * 1024 + 10) },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(413);
  expect(await res.text()).toContain('El envío es demasiado grande');
});

test('un cuerpo chunked (sin Content-Length) de más de 1 MB → 413', async () => {
  const status = await new Promise<number>((resolve, reject) => {
    const req = http.request(`${APP_URL}/bookmarklet/guardar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Transfer-Encoding': 'chunked' },
    });
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    let answered = false;
    req.on('response', () => (answered = true));
    req.on('error', (err) => (answered ? undefined : reject(err)));
    const piece = Buffer.alloc(64 * 1024, 0x61);
    let sent = 0;
    const pump = () => {
      while (sent < 2 * 1024 * 1024) {
        sent += piece.length;
        if (!req.write(piece)) return void req.once('drain', pump);
      }
      req.end();
    };
    pump();
  });
  expect(status).toBe(413);
});
