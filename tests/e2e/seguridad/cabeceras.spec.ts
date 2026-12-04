// Cabeceras de seguridad de las páginas y aislamiento del popup respecto a la página que lo abre.
import { test, expect, APP_URL, SITE_URL } from '../fixtures/test.ts';

test('las páginas llevan CSP estricta, COOP, nosniff, no-referrer y anti-iframe', async ({ page }) => {
  const res = await page.request.get('/entrar');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("script-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain("base-uri 'none'");
  expect(h['cross-origin-opener-policy']).toBe('same-origin');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['x-frame-options']).toBe('DENY');
});

test('COOP: la página que abre Pincushion (p. ej. donde se pulsa el bookmarklet) pierde el control de la ventana', async ({ page, context }) => {
  await page.goto(`${SITE_URL}/articulo`);
  const [popup] = await Promise.all([
    context.waitForEvent('page'),
    page.evaluate((url) => {
      (window as unknown as { __p: Window | null }).__p = window.open(url, 'pincushion', 'width=520,height=640');
    }, `${APP_URL}/bookmarklet/guardar`),
  ]);
  await popup.waitForLoadState('load');
  // Con Cross-Origin-Opener-Policy: same-origin el navegador separa los contextos: el handle queda "cerrado"
  // y el popup no ve a su opener, así que la página hostil no puede navegarlo ni sondearlo.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __p: Window | null }).__p?.closed)).toBe(true);
  expect(await popup.evaluate(() => window.opener)).toBeNull();
});
