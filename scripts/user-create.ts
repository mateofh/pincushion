// npm run user:create -- --email tu@correo [--timezone Europe/Madrid]
// Crea el dueño de una biblioteca. No hay registro público.
// La contraseña se pide sin eco en la terminal o se lee de la entrada estándar (`… < archivo`, o una tubería).
// `--password '…'` sigue funcionando, pero queda en el historial de la shell y en la lista de procesos.
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { loadConfig } from '../src/server/config.ts';
import { openDb, pendingMigrations } from '../src/server/db/sqlite.ts';
import { hashPassword } from '../src/server/crypto.ts';
import { isValidTimeZone, newPasswordProblem } from '../src/server/auth/account.ts';

let values: { email?: string; password?: string; timezone?: string };
try {
  ({ values } = parseArgs({ options: { email: { type: 'string' }, password: { type: 'string' }, timezone: { type: 'string', default: 'UTC' } } }));
} catch (err) {
  console.error(`${(err as Error).message}\nUso: npm run user:create -- --email tu@correo [--timezone Europe/Madrid] (la contraseña se pide sin eco)`);
  process.exit(1);
}
const email = (values.email ?? '').trim().toLowerCase();
const password = values.password ?? (await readPassword());
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length < 3 || email.length > 254) {
  console.error('Email inválido. Uso: npm run user:create -- --email tu@correo --password "…"');
  process.exit(1);
}
if (values.password !== undefined) {
  console.error('Aviso: --password queda en el historial de la shell. La próxima vez omítelo y escríbela cuando se pida.');
}
const pwProblem = newPasswordProblem(password);
if (pwProblem) {
  console.error(pwProblem.replace('La contraseña nueva', 'La contraseña'));
  process.exit(1);
}
if (!isValidTimeZone(values.timezone)) {
  console.error(`Zona horaria desconocida: ${values.timezone} (usa un nombre IANA, p. ej. Europe/Madrid)`);
  process.exit(1);
}
const config = loadConfig();
const db = openDb(config.DATABASE_PATH);
if (pendingMigrations(db).length) {
  console.error('Hay migraciones pendientes. Ejecuta primero: npm run db:migrate');
  process.exit(1);
}
const now = Date.now();
try {
  db.run('INSERT INTO users (email, password_hash, timezone, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', email, await hashPassword(password), values.timezone!, now, now);
  console.log(`Usuario creado: ${email}`);
} catch (err) {
  if (String(err).includes('UNIQUE')) {
    console.error(`Ya existe un usuario con el email ${email}.`);
    process.exit(1);
  }
  throw err;
}
db.close();

/** Contraseña sin eco si hay terminal; si no, la primera línea de la entrada estándar. */
async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    let data = '';
    for await (const chunk of process.stdin) {
      data += chunk;
      if (data.length > 10_000) break;
    }
    return data.split(/\r?\n/)[0] ?? '';
  }
  const ask = (q: string) =>
    new Promise<string>((resolve) => {
      const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
      const internal = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
      let prompted = false;
      internal._writeToOutput = (str: string) => {
        if (!prompted) {
          prompted = true;
          internal.output.write(str);
        }
      };
      rl.question(q, (answer) => {
        rl.close();
        process.stdout.write('\n');
        resolve(answer);
      });
    });
  const first = await ask('Contraseña: ');
  const again = await ask('Repite la contraseña: ');
  if (first !== again) {
    console.error('Las contraseñas no coinciden.');
    process.exit(1);
  }
  return first;
}
