'use strict';

/**
 * `npm run db:push` — بيشغّل prisma db push وبعدها بيتأكد إن قيود المحفظة موجودة.
 *
 * السبب: الضمانات الحقيقية للمحفظة (تريجر wallet_entry_no_negative والفهرس الفريد
 * WalletEntry_ref_unique) مش ممكن تتكتب في prisma/schema.prisma، فـdb push
 * (اللي بيعيد بناء الجداول من الـschema) ممكن يشيلهم. الأمر ده بيرجّعهم بعد كل push
 * وبيفشل لو مش موجودين.
 *
 * الترحيلات (prisma migrate deploy) هي الطريق الموصى به، وده حزام أمان إضافي.
 */

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const REQUIRED = [
  { kind: 'trigger', name: 'wallet_entry_no_negative' },
  { kind: 'index', name: 'WalletEntry_ref_unique' },
];

async function ensure() {
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS wallet_entry_no_negative
    AFTER INSERT ON "WalletEntry"
    BEGIN
      SELECT RAISE(ABORT, 'NEGATIVE_BALANCE')
      WHERE (SELECT COALESCE(SUM(amount), 0) FROM "WalletEntry" WHERE userId = NEW.userId) < 0;
    END;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "WalletEntry_ref_unique"
    ON "WalletEntry"(refType, refId) WHERE refType IS NOT NULL AND refId IS NOT NULL;
  `);
}

async function check() {
  const triggers = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = 'wallet_entry_no_negative'");
  const indexes = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'WalletEntry_ref_unique'");
  const missing = [];
  if (!triggers.length) missing.push(REQUIRED[0].name);
  if (!indexes.length) missing.push(REQUIRED[1].name);
  return missing;
}

(async () => {
  const push = spawnSync(process.execPath, [path.join(__dirname, '..', 'node_modules', 'prisma', 'build', 'index.js'), 'db', 'push'], {
    cwd: path.join(__dirname, '..'),
    env: process.env,
    stdio: 'inherit',
  });
  if (push.status !== 0) process.exit(push.status || 1);

  await ensure();
  const missing = await check();
  await prisma.$disconnect();
  if (missing.length) {
    console.error(`✘ قيود المحفظة مش موجودة بعد db push: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log('✔ قيود المحفظة موجودة (تريجر الرصيد + فهرس المرجع الفريد)');
})();
