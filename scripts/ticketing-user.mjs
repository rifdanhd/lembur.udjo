// Run via `npm run ticketing:local -- user ...`. Never load a shared .env.
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/ticketing/visitor-auth.ts';
import { assertLocalAuthDatabase } from '../lib/ticketing/local-config.ts';
import { z } from 'zod';
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline/promises';

assertLocalAuthDatabase();
const action = process.argv[2];
const args = Object.fromEntries(process.argv.slice(3).map(arg => { const index = arg.indexOf('='); return [arg.slice(0, index).replace(/^--/, ''), arg.slice(index + 1)]; }));
const email = z.email().trim().transform(v => v.toLowerCase()).parse(args.email);
const db = new PrismaClient();
try {
  if (action === 'create') {
    const name = z.string().trim().min(2).max(100).parse(args.name);
    const role = z.enum(['STAFF', 'ADMIN']).parse(args.role);
    // Password is supplied through stdin, never argv or stdout/shell history.
    if (process.stdin.isTTY) process.stdout.write('Kata sandi (minimal 12 karakter; tidak ditampilkan): ');
    const silent = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
    const input = createInterface({ input: process.stdin, output: silent, terminal: Boolean(process.stdin.isTTY) });
    const line = await input[Symbol.asyncIterator]().next(); input.close();
    if (process.stdin.isTTY) process.stdout.write('\n');
    const password = z.string().min(12).max(128).parse(line.value);
    const passwordHash = await hashPassword(password);
    const user = await db.$transaction(async tx => {
      const created = await tx.user.create({ data: { name, email, role, passwordHash, active: true } });
      await tx.auditLog.create({ data: { actorId: created.id, action: 'STAFF_CREATED_CLI', entityType: 'User', entityId: created.id, metadata: { role } } });
      return created;
    });
    console.log(JSON.stringify({ id: user.id, email: user.email, role: user.role, active: user.active }));
  } else if (action === 'disable') {
    await db.$transaction(async tx => {
      const user = await tx.user.update({ where: { email }, data: { active: false } });
      await tx.staffSession.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.create({ data: { action: 'STAFF_DISABLED_CLI', entityType: 'User', entityId: user.id } });
    });
    console.log('Akun dinonaktifkan; semua sesi dicabut.');
  } else throw Error('Gunakan create --email=... --name=... --role=STAFF|ADMIN atau disable --email=...');
} catch {
  console.error('Perintah gagal. Periksa parameter, sandi minimal 12 karakter, serta email yang belum dipakai.');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
