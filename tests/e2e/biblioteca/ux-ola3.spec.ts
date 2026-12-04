// Revisión de UX de la Ola 3: barra de lote fija sin tapar contenido, foco tras acciones HTMX,
// dominio legible en la lista móvil y error de URL junto al campo.
import { test, expect, seedBookmarks } from '../fixtures/test.ts';
import { seedMany } from './helpers.ts';

test.describe('barra de lote fija', () => {
  test('no tapa el último enlace con selección y deja sitio al final @movil', async ({ signedIn: page, owner }) => {
    seedMany(owner, 14, 'Lote');
    await page.goto('/?vista=lista');
    await page.locator('article input[type=checkbox]').last().check();
    const bar = page.locator('[data-bulk-bar]');
    await expect(bar).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const [barBox, lastBox] = await Promise.all([bar.boundingBox(), page.locator('article').last().boundingBox()]);
    expect(lastBox!.y + lastBox!.height, 'el último enlace queda por encima de la barra de lote').toBeLessThanOrEqual(barBox!.y + 1);
  });

  test('en móvil el botón flotante "Guardar enlace" cede su sitio mientras hay selección y vuelve después @movil @solo-movil', async ({ signedIn: page, owner }) => {
    seedMany(owner, 4, 'Cta');
    await page.goto('/');
    const cta = page.getByRole('link', { name: 'Guardar enlace' });
    await expect(cta).toBeVisible();
    await page.getByLabel('Seleccionar «Cta 1»').check();
    await expect(cta).toBeHidden();
    await expect(page.locator('[data-bulk-bar]')).toBeVisible();
    await page.getByLabel('Seleccionar «Cta 1»').uncheck();
    await expect(cta).toBeVisible();
  });
});

test.describe('foco tras acciones con HTMX', () => {
  test('favorito devuelve el foco al mismo botón @movil', async ({ signedIn: page, owner }) => {
    seedMany(owner, 3, 'Foco');
    await page.goto('/');
    const btn = page.locator('article').first().getByRole('button', { name: 'Marcar como favorito' });
    await btn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('article').first().getByRole('button', { name: 'Quitar de favoritos' })).toBeFocused();
  });

  test('mover a la papelera lleva el foco al aviso, que anuncia el resultado y ofrece Deshacer @movil', async ({ signedIn: page, owner }) => {
    seedMany(owner, 3, 'Papel');
    await page.goto('/');
    const btn = page.getByRole('button', { name: /^Mover «Papel \d» a la papelera$/ }).first();
    await btn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#flash')).toContainText('papelera');
    await expect(page.locator('#flash [data-flash], #flash .flash').first()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#flash').getByRole('button', { name: 'Deshacer' })).toBeFocused();
  });

  test('una acción de lote lleva el foco al aviso @movil', async ({ signedIn: page, owner }) => {
    seedMany(owner, 3, 'Bulto');
    await page.goto('/');
    await page.getByLabel('Seleccionar «Bulto 1»').check();
    await page.getByRole('button', { name: 'Favorito', exact: true }).click();
    await expect(page.locator('#flash')).toContainText('favorito');
    await expect(page.locator('#flash [data-flash], #flash .flash').first()).toBeFocused();
  });
});

test('lista en móvil: el dominio se lee entero, las acciones van debajo @movil @solo-movil', async ({ signedIn: page, owner }) => {
  seedBookmarks(owner, [{ url: 'https://sitio.example.com/uno', title: 'Un enlace con dominio normal' }]);
  await page.goto('/?vista=lista');
  const domain = page.locator('article .domain').first();
  const m = await domain.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(m.sw, 'dominio sin truncar').toBeLessThanOrEqual(m.cw);
  const [title, acts] = await Promise.all([page.locator('article h2').first().boundingBox(), page.locator('article .acts').first().boundingBox()]);
  expect(acts!.y).toBeGreaterThan(title!.y + title!.height);
});

test('Guardar: el error de la URL aparece justo bajo el campo, antes de la ayuda @movil', async ({ signedIn: page }) => {
  await page.goto('/guardar');
  await page.getByLabel('URL').fill('esto no es una url');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const [input, err, hint] = await Promise.all([page.locator('#url').boundingBox(), page.locator('#url-error').boundingBox(), page.locator('#url-hint').boundingBox()]);
  expect(err!.y).toBeGreaterThanOrEqual(input!.y + input!.height);
  expect(err!.y).toBeLessThan(hint!.y);
});
