// Prueba del esqueleto (Ola 0): guardar, fusionar duplicados, buscar en el excerpt y aislamiento entre usuarios.
import { describe, expect, it } from 'vitest';
import { setup, tagNames } from './data/setup.ts';
import { highlightToHtml } from '../../src/domain/highlight.ts';

describe('esqueleto', () => {
  it('guarda, fusiona por URL normalizada y aísla usuarios', async () => {
    const { alice, bob, bookmarks } = await setup();

    const a = bookmarks.save(alice, { url: 'https://www.example.com/pan/?utm_source=x', title: 'Pan', tags: ['cocina'] }, 'web');
    const b = bookmarks.save(alice, { url: 'http://example.com/pan', tags: ['masa madre'] }, 'web');
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.bookmark.id).toBe(a.bookmark.id);
    expect(tagNames(b.bookmark)).toEqual(['cocina', 'masa madre']);

    expect(bookmarks.list(alice, {}).items).toHaveLength(1);
    expect(bookmarks.list(bob, {}).items).toHaveLength(0);
  });

  it('encuentra una frase que solo está en el excerpt y la resalta en un solo <mark>', async () => {
    const { app, alice, bob, bookmarks, search } = await setup();
    const { bookmark } = bookmarks.save(alice, { url: 'https://example.com/a', title: 'Notas de cocina' }, 'web');
    app.db.run("UPDATE bookmarks SET excerpt = 'El secreto es la fermentación lenta en frío durante la noche.' WHERE id = ?", bookmark.id);

    const results = search.search(alice, { q: 'fermentacion lenta' }).items;
    expect(results).toHaveLength(1);
    expect(results[0]!.excerptHtml).toContain('<mark>fermentación lenta</mark>');
    expect(search.search(bob, { q: 'fermentacion lenta' }).items).toHaveLength(0);
  });

  it('escapa HTML en el resaltado', () => {
    expect(highlightToHtml('<img src=x onerror=alert(1)> \u0002hola\u0003')).toBe('&lt;img src=x onerror=alert(1)&gt; <mark>hola</mark>');
  });
});
