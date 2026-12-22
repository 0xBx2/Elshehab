'use strict';

/**
 * نقطة تشغيل المنصة على السيرفر.
 *
 * ده الملف اللي البانل (Pterodactyl) بيشغّله: MAIN_FILE = start.js
 * بيعمل 3 حاجات بالترتيب:
 *   1. يتأكد إن متغيّرات البيئة الأساسية موجودة (وبيفشل برسالة عربية واضحة لو ناقصة).
 *   2. يبني المشروع لو مفيش نسخة بناء صالحة، أو لو المصدر اتغيّر بعد آخر بناء.
 *   3. يشغّل السيرفر على 0.0.0.0:$PORT.
 *
 * مفيش بناء مع كل restart: لو .next/BUILD_ID موجود وأحدث من كل ملفات المصدر،
 * بينطلق على طول ويقول في اللوج إنه بيستخدم البناء الموجود.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = __dirname;

/**
 * قراءة .env لو موجود (في البانل المتغيّرات بتيجي من البيئة، وده للتشغيل المحلي).
 * مفيش مكتبة خارجية: قراءة بسيطة KEY=VALUE، والمتغيّرات اللي في البيئة بتغلب الملف.
 */
function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();
const NEXT_BIN = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
const BUILD_ID = path.join(ROOT, '.next', 'BUILD_ID');

// المجلدات والملفات اللي تغييرها معناه إن البناء لازم يتعمل تاني
const SOURCES = ['app', 'components', 'lib', 'prisma', 'public', 'next.config.js', 'jsconfig.json', 'package.json'];

/* رسائل الكونسول كلها إنجليزي ASCII — البانل بيعرض الكونسول خام، والعربي بيطلع مشوّه */
function fail(message) {
  console.error('');
  console.error('[ERROR] ' + message);
  console.error('');
  process.exit(1);
}

function log(message) {
  console.log('  ' + message);
}

/* ---------------------------- 1) متغيّرات البيئة ---------------------------- */

function resolvePort() {
  const candidates = ['PORT', 'SERVER_PORT'];
  for (const name of candidates) {
    const raw = String(process.env[name] || '').trim();
    if (!raw) continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0 && value < 65536) return { port: value, name };
    fail(`Environment variable ${name} is set to "${raw}", which is not a valid port (1-65535). Fix ${name} or remove it.`);
  }
  fail(
    'No port configured. Set the PORT environment variable, or SERVER_PORT if your panel provides that one.\n' +
      '      Checked: PORT, SERVER_PORT. Pterodactyl eggs usually pass SERVER_PORT; a plain Docker/VPS setup usually passes PORT.'
  );
  return null;
}

const resolved = resolvePort();
const PORT = resolved.port;
const PORT_SOURCE = resolved.name;

if (!process.env.DATABASE_URL) {
  fail(
    'Environment variable DATABASE_URL is not set. It must point at the SQLite file, for example:\n' +
      '      DATABASE_URL="file:/home/container/elshehab-data/elshehab.db"'
  );
}

if (!process.env.UPLOAD_DIR) {
  log('WARN: UPLOAD_DIR is not set - using ./elshehab-data/uploads');
}

if (!process.env.BASE_URL) {
  log('WARN: BASE_URL is not set - using http://localhost:' + PORT);
}

// في الإنتاج دايمًا
process.env.NODE_ENV = 'production';

/* ------------------------- 2) هل محتاجين بناء جديد؟ ------------------------- */

function newestSourceMtime(dirPath) {
  let newest = 0;

  function walk(target) {
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      return;
    }

    if (stat.isDirectory()) {
      // node_modules و .next و الملفات المؤقتة مش مصدر
      const name = path.basename(target);
      if (name === 'node_modules' || name === '.next' || name === '.git' || name === 'shots') return;
      for (const child of fs.readdirSync(target)) walk(path.join(target, child));
      return;
    }

    if (stat.mtimeMs > newest) newest = stat.mtimeMs;
  }

  walk(dirPath);
  return newest;
}

function needsBuild() {
  if (!fs.existsSync(BUILD_ID)) {
    return { build: true, reason: 'no build yet (.next/BUILD_ID is missing)' };
  }

  const builtAt = fs.statSync(BUILD_ID).mtimeMs;
  let newest = 0;
  for (const entry of SOURCES) {
    const full = path.join(ROOT, entry);
    if (!fs.existsSync(full)) continue;
    const mtime = fs.statSync(full).isDirectory() ? newestSourceMtime(full) : fs.statSync(full).mtimeMs;
    if (mtime > newest) newest = mtime;
  }

  if (newest > builtAt) {
    return { build: true, reason: 'sources changed since the last build' };
  }

  return { build: false, reason: 'existing build is up to date' };
}

/* ------------------------------- 3) التنفيذ ------------------------------- */

function run(command, args, label) {
  log(label);
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
  if (result.status !== 0) {
    fail(`Step failed: ${label} (exit code ${result.status}). Read the output above this line.`);
  }
}

/** هل الـschema أحدث من آخر توليد للعميل؟ */
function schemaChanged() {
  const schemaPath = path.join(ROOT, 'prisma', 'schema.prisma');
  if (!fs.existsSync(schemaPath)) return false;
  const schemaTime = fs.statSync(schemaPath).mtimeMs;
  const clientPath = path.join(ROOT, 'node_modules', '.prisma', 'client', 'index.js');
  if (!fs.existsSync(clientPath)) return true;
  return schemaTime > fs.statSync(clientPath).mtimeMs;
}

function main() {
  console.log('');
  log(`Elshehab platform starting on port ${PORT} (from ${PORT_SOURCE})`);
  console.log('');

  // قاعدة البيانات: ترقية المخطط لو فيه migrations (آمنة ومتكررة)
  if (fs.existsSync(path.join(ROOT, 'prisma', 'migrations'))) {
    run(process.execPath, [path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'], 'step 1/3: prisma migrate deploy (database schema)');
  }

  // أول أدمن: بيشتغل بس لو ADMIN_PHONE متظبط، وهو آمن على كل تشغيل
  if (String(process.env.ADMIN_PHONE || '').trim()) {
    run(
      process.execPath,
      [path.join(ROOT, 'prisma', 'seed.js')],
      'step 1b/3: seed admin account (idempotent, no demo content)'
    );
  }

  // العميل بيتولّد من جديد لو schema.prisma اتغيّر — migrate لوحدها مش بتحدّث العميل
  if (schemaChanged()) {
    log('step 1c/3: prisma generate (schema changed)');
    run(process.execPath, [path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js'), 'generate'], 'step 1c/3: prisma generate');
  }

  const decision = needsBuild();
  if (decision.build) {
    log(`step 2/3: next build required (${decision.reason}) - this takes a minute or two`);
    run(process.execPath, [NEXT_BIN, 'build'], 'step 2/3: next build');
    log('Build finished.');
  } else {
    log(`step 2/3: reusing the existing build (${decision.reason})`);
  }

  console.log('');
  log(`step 3/3: next start on 0.0.0.0:${PORT}`);

  // next start في نفس العملية الجذرية، وبيفوّر إشارات الإيقاف
  const server = spawn(process.execPath, [NEXT_BIN, 'start', '-H', '0.0.0.0', '-p', String(PORT)], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });

  const stop = (signal) => {
    log(`Received ${signal} - shutting down.`);
    if (!server.killed) server.kill(signal);
  };

  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));

  server.on('exit', (code) => {
    log(`Server exited (code ${code}).`);
    process.exit(code === null ? 0 : code);
  });
}

main();
