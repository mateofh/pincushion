// APP_SECRET: el valor de ejemplo de .env.example es público y no debe arrancar la app en ningún entorno.
import { describe, expect, it } from 'vitest';
import { EXAMPLE_APP_SECRET, isPlaceholderSecret, loadConfig } from '../../../src/server/config.ts';

const base = { APP_ORIGIN: 'http://localhost:4321', DATABASE_PATH: ':memory:' };

describe('APP_SECRET', () => {
  it.each(['development', 'test', 'production'])('rechaza el valor de .env.example con NODE_ENV=%s', (env) => {
    expect(() => loadConfig({ ...base, NODE_ENV: env, APP_SECRET: EXAMPLE_APP_SECRET })).toThrow(/valor de ejemplo de \.env\.example/);
  });

  it('rechaza variantes del ejemplo (espacios, mayúsculas, sufijos)', () => {
    expect(isPlaceholderSecret(`  ${EXAMPLE_APP_SECRET.toUpperCase()} `)).toBe(true);
    expect(isPlaceholderSecret('cambia-esto-por-otra-cosa-larguisima-0123456789')).toBe(true);
    expect(() => loadConfig({ ...base, APP_SECRET: 'cambia-esto-por-otra-cosa-larguisima-0123456789' })).toThrow(/APP_SECRET/);
  });

  it('el valor de ejemplo coincide con .env.example', async () => {
    const { readFileSync } = await import('node:fs');
    const line = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8').split('\n').find((l) => l.startsWith('APP_SECRET='));
    // Si docs cambia el placeholder, esta prueba avisa para actualizar EXAMPLE_APP_SECRET.
    expect(isPlaceholderSecret(line!.slice('APP_SECRET='.length))).toBe(true);
  });

  it('sigue rechazando secretos cortos y acepta uno propio', () => {
    expect(() => loadConfig({ ...base, APP_SECRET: 'corto' })).toThrow(/al menos 32/);
    expect(loadConfig({ ...base, APP_SECRET: 'x'.repeat(16) + 'secreto-propio-0123456789' }).APP_SECRET).toHaveLength(41);
  });
});
