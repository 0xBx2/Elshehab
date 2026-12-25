'use strict';

/**
 * مشغّل الاختبارات: بيجهّز قاعدة بيانات مؤقتة وسيرفر محلي خاص بالاختبار،
 * بيشغّل الاختبارات عليهم، وبعدين بيمسح الاتنين.
 *
 *   npm run test:run                       كل اختبارات الكتابة
 *   npm run test:run -- scripts/wallet-report-tests.js
 *
 * أي اختبار بيتشغّل من غير المشغّل ده بيرفض يشتغل (scripts/test-guard.js)،
 * عشان محدش يعدّل قاعدة بيانات حقيقية بالغلط.
 */

const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

const DEFAULT_TESTS = [
  'scripts/admin-bootstrap-tests.js',
  'scripts/homework-tests.js',
  'scripts/notify-tests.js',
  'scripts/reminder-tests.js',
  'scripts/wallet-report-tests.js',
  'scripts/reconcile-tests.js',
  'scripts/students-filter-tests.js',
  'scripts/lab-tests.js',
  'scripts/log-tests.js',
  'scripts/report-file-tests.js',
  'scripts/report-tests.js',
  'scripts/backup-tests.js',
  'scripts/students-import-tests.js',
  'scripts/account-password-tests.js',
  'scripts/two-factor-tests.js',
  'scripts/two-factor-ui-tests.js',
  'scripts/material-download-tests.js',
  'scripts/security-guards-tests.js',
  'scripts/reminder-prefs-tests.js',
  'scripts/lab-content-tests.js',
  'scripts/analytics-tests.js',
  'scripts/exam-improvements-tests.js',
  'scripts/parents-activity-tests.js',
  'scripts/favorites-notes-tests.js',
  'scripts/lesson-video-tests.js',
  'scripts/planner-tests.js',
  'scripts/search-tests.js',
  'scripts/bulk-students-tests.js',
  'scripts/scheduled-publish-tests.js',
  'scripts/wallet-receipt-tests.js',
  'scripts/maintenance-tests.js',
  'scripts/security-tests.js',
  'scripts/maintenance-panel-tests.js',
  'scripts/uploads-archive-tests.js',
  'scripts/quota-code-tests.js',
  'scripts/totp-tests.js',
  'scripts/code-tests.js',
  'scripts/verify-tests.js',
  'scripts/money-audit-tests.js',
  'scripts/privacy-tests.js',
  'scripts/contrast-audit.js',
  'scripts/security-audit-tests.js',
  'scripts/email-gate-tests.js',
  'scripts/security-units-tests.js',
];

const requested = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const tests = requested.length ? requested : DEFAULT_TESTS;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function run(command, args, env, label) {
  const result = spawnSync(command, args, { cwd: ROOT, env, encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(`\n✘ ${label} فشل:\n${(result.stdout || '').slice(-2000)}\n${(result.stderr || '').slice(-2000)}`);
    process.exit(1);
  }
  return result.stdout || '';
}

async function waitForServer(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return true;
    } catch {
      /* لسه بيقوم */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elshabab-test-'));
  const dbFile = path.join(dir, 'elshabab.test.db');
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;

  const env = {
    ...process.env,
    DATABASE_URL: `file:${dbFile}`,
    BASE_URL: baseUrl,
    ELSHABAB_TEST_ENV: '1',
    PORT: String(port),
    UPLOAD_DIR: path.join(dir, 'uploads'),
    ADMIN_PHONE: '01000000001',
    ADMIN_PASSWORD: 'admin12345',
    ADMIN_NAME: 'محمد سامي',
  };

  let server = null;
  let failures = 0;

  try {
    fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

    console.log(`قاعدة مؤقتة: ${dbFile}`);
    run(process.execPath, [path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'], env, 'تهيئة قاعدة الاختبار');

    const seed = spawnSync(process.execPath, [path.join(ROOT, 'prisma', 'seed.js'), '--demo'], { cwd: ROOT, env, encoding: 'utf8' });
    if (seed.status !== 0) {
      console.error(`✘ تجهيز بيانات الاختبار فشل:\n${(seed.stdout || '').slice(-1000)}\n${(seed.stderr || '').slice(-1000)}`);
      process.exit(1);
    }

    // حساب الاختبار مابيبدأش بحالة «باسورد مؤقت»، وإلا كل اختبار هيتحول لصفحة التغيير.
    // (اختبار أول دخول بيعمل أدمن خاص بيه متعلّم عليه، فالحالة دي بتتختبر لوحدها.)
    const prep = spawnSync(process.execPath, ['-e', `
      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();
      prisma.user.updateMany({ where: { role: 'admin' }, data: { mustChangePassword: false } })
        .then((r) => { console.log('cleared', r.count); return prisma.$disconnect(); })
        .catch(async (e) => { console.error(e.message); await prisma.$disconnect(); process.exit(1); });
    `], { cwd: ROOT, env, encoding: 'utf8' });
    if (prep.status !== 0) {
      console.error(`✘ تجهيز حساب الاختبار فشل: ${(prep.stderr || '').slice(-500)}`);
      process.exit(1);
    }

    console.log(`تشغيل السيرفر على ${baseUrl}`);
    server = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: ROOT,
      env: { ...env, NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout.on('data', () => {});
    server.stderr.on('data', (chunk) => process.stderr.write(chunk));

    if (!(await waitForServer(`${baseUrl}/login`))) {
      console.error('✘ السيرفر ماقامش في الوقت المتوقع');
      process.exit(1);
    }

    for (const test of tests) {
      const file = path.resolve(ROOT, test);
      if (!fs.existsSync(file)) {
        console.error(`✘ الاختبار مش موجود: ${test}`);
        failures += 1;
        continue;
      }
      console.log(`\n── ${test}`);
      const result = spawnSync(process.execPath, [file], { cwd: ROOT, env: { ...env, NODE_ENV: 'test' }, encoding: 'utf8' });
      const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
      const lines = output.split('\n');
      const failed = lines.filter((line) => line.startsWith('✘'));
      // اختبار واحد بالطلب: بنطبع كل سطوره عشان تبقى دليل كامل في التقرير.
      const verbose = requested.length === 1;
      console.log((verbose ? lines : failed.length ? failed.concat(lines.slice(-2)) : lines.slice(-3)).join('\n'));
      if (result.status !== 0) failures += 1;
    }
  } finally {
    if (server) {
      server.kill('SIGTERM');
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!server.killed) server.kill('SIGKILL');
    }
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`\nتنضيف: القاعدة المؤقتة والسيرفر اتشالوا (${dir})`);
  }

  console.log(failures ? `\n✘ ${failures} اختبار فشل` : `\n✔ ${tests.length} اختبار نجحوا`);
  process.exit(failures ? 1 : 0);
})();
