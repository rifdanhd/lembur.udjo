import { spawn, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync, openSync, closeSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { localEnv, localRoot, pgBin } from './lib/ticketing-local-env.mjs';

const action = process.argv[2];
const env = { ...localEnv(), LUP_TEST_DIST_DIR: action === 'build' ? '.next-auth-build' : '.next-auth-local' };
function run(cmd, args, extra = {}) {
  const result = spawnSync(cmd, args, { env, encoding: 'utf8', ...extra });
  if (result.status !== 0) throw Error(`Perintah lokal gagal: ${cmd} ${args[0] || ''}. Periksa log di .local/ticketing-auth.`);
  return result.stdout;
}
const data = resolve(localRoot, 'postgres');
if (action === 'up') {
  if (!existsSync(resolve(data, 'PG_VERSION'))) {
    const password = JSON.parse(readFileSync(resolve(localRoot, 'secrets.json'), 'utf8')).password;
    const pwfile = resolve(localRoot, 'postgres-password');
    writeFileSync(pwfile, password, { mode: 0o600 });
    run(resolve(pgBin, 'initdb'), ['-D', data, '-U', 'ticketing_local', '--auth-local=trust', '--auth-host=scram-sha-256', '--pwfile', pwfile, '--no-locale', '--encoding=UTF8']);
  }
  if (spawnSync(resolve(pgBin, 'pg_ctl'), ['-D', data, 'status'], { env, stdio: 'ignore' }).status !== 0)
    run(resolve(pgBin, 'pg_ctl'), ['-D', data, '-l', resolve(localRoot, 'postgres.log'), '-o', `-h 127.0.0.1 -p 55432 -k ${localRoot}`, '-w', 'start']);
  const psql = resolve(pgBin, 'psql');
  const args = ['-h', '127.0.0.1', '-p', '55432', '-U', 'ticketing_local'];
  const found = run(psql, [...args, '-d', 'postgres', '-tAc', "SELECT 1 FROM pg_database WHERE datname='ticketing_auth_local'"]);
  if (found.trim() !== '1') run(resolve(pgBin, 'createdb'), [...args, 'ticketing_auth_local']);
  const mailpit = process.env.TICKETING_MAILPIT_BIN || resolve(localRoot, 'bin/mailpit');
  let live = false;
  try { live = (await fetch('http://127.0.0.1:18025/api/v1/info', { signal: AbortSignal.timeout(1500) })).ok; } catch { /* not running */ }
  if (!live) {
    if (!existsSync(mailpit)) throw Error('Mailpit belum tersedia. Letakkan binari resmi di .local/ticketing-auth/bin/mailpit atau set TICKETING_MAILPIT_BIN.');
    const log = openSync(resolve(localRoot, 'mailpit.log'), 'a');
    const child = spawn(mailpit, ['--listen', '127.0.0.1:18025', '--smtp', '127.0.0.1:11025', '--database', resolve(localRoot, 'mailpit.db')], { detached: true, stdio: ['ignore', log, log], env: { PATH: process.env.PATH, HOME: process.env.HOME } });
    closeSync(log); child.unref(); writeFileSync(resolve(localRoot, 'mailpit.pid'), String(child.pid));
    for (let i = 0; i < 30; i++) {
      try { if ((await fetch('http://127.0.0.1:18025/api/v1/info')).ok) { live = true; break; } } catch { /* startup */ }
      await new Promise(r => setTimeout(r, 200));
    }
    if (!live) throw Error('Mailpit gagal mulai; periksa log lokal.');
  }
  console.log('PostgreSQL: 127.0.0.1:55432/ticketing_auth_local\nMailpit: http://127.0.0.1:18025 (SMTP 11025)');
} else if (action === 'down') {
  if (spawnSync(resolve(pgBin, 'pg_ctl'), ['-D', data, 'status'], { env, stdio: 'ignore' }).status === 0) run(resolve(pgBin, 'pg_ctl'), ['-D', data, '-m', 'fast', '-w', 'stop']);
  const file = resolve(localRoot, 'mailpit.pid');
  if (existsSync(file)) { try { process.kill(Number(readFileSync(file, 'utf8')), 'SIGTERM'); } catch { /* already stopped */ } }
} else {
  let command;
  if (action === 'migrate') command = [process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy']];
  else if (action === 'dev') command = [process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '3001']];
  else if (action === 'build') command = [process.execPath, ['node_modules/next/dist/bin/next', 'build', '--webpack']];
  else if (action === 'test') command = [process.execPath, ['--conditions=react-server', '--import', 'tsx', '--test', '--test-concurrency=1', 'tests/ticketing-auth.test.ts']];
  else if (action === 'capacity') command = [process.execPath, ['--conditions=react-server', '--import', 'tsx', '--test', '--test-concurrency=1', 'tests/ticketing-capacity.test.ts']];
  else if (action === 'seed-schedules') command = [process.execPath, ['--import', 'tsx', 'scripts/ticketing-seed-schedules.mjs', ...process.argv.slice(3)]];
  else if (action === 'browser') command = [process.execPath, ['--import', 'tsx', 'scripts/test-ticketing-auth-browser.mjs']];
  else if (action === 'offline-browser') command = [process.execPath, ['--import', 'tsx', 'scripts/test-offline-checkin-browser.mjs']];
  else if (action === 'cleanup') command = [process.execPath, ['--import', 'tsx', 'scripts/ticketing-auth-cleanup.mjs']];
  else if (action === 'user') command = [process.execPath, ['--import', 'tsx', 'scripts/ticketing-user.mjs', ...process.argv.slice(3)]];
  else throw Error('Gunakan: up, down, migrate, dev, build, test, browser, cleanup, user.');
  const child = spawn(command[0], command[1], { env, stdio: 'inherit' });
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
  process.exitCode = await new Promise(resolveCode => child.on('exit', code => resolveCode(code ?? 1)));
}
