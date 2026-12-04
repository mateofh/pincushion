// user:create sin --password: la contraseña llega por la entrada estándar (no queda en el historial ni en `ps`).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createTempDb, ROOT, type TempDb } from './run.ts';
import { verifyPassword } from '../../../src/server/crypto.ts';

let tmp: TempDb | undefined;
afterEach(() => tmp?.cleanup());

function run(env: Record<string, string>, args: string[], input: string) {
  return spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join('scripts', 'user-create.ts'), ...args], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    input,
    encoding: 'utf8',
    timeout: 30_000,
  });
}

describe('user:create', () => {
  it('lee la contraseña de stdin si falta --password', async () => {
    tmp = createTempDb();
    const r = run(tmp.env, ['--email', 'Nueva@Example.com'], 'una-contraseña-larga\nlinea-ignorada\n');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toContain('--password');
    const db = tmp.open();
    const row = db.get<{ password_hash: string }>('SELECT password_hash FROM users WHERE email = ?', 'nueva@example.com');
    db.close();
    expect(await verifyPassword('una-contraseña-larga', row!.password_hash)).toBe(true);
  });

  it('con --password funciona pero avisa del historial', () => {
    tmp = createTempDb();
    const r = run(tmp.env, ['--email', 'otra@example.com', '--password', 'otra-contraseña-larga'], '');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain('historial');
  });

  it('stdin vacío → contraseña corta rechazada, sin crear usuario', () => {
    tmp = createTempDb();
    const r = run(tmp.env, ['--email', 'vacia@example.com'], '');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/al menos 10 caracteres/);
    const db = tmp.open();
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM users')!.n).toBe(0);
    db.close();
  });
});
