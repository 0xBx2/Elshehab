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

function fail(message) {
  console.error('');
  console.error('  ✖ ' + message);
  console.error('');
  process.exit(1);
}

function log(message) {
  console.log('  ' + message);
}

/* ---------------------------- 1) متغيّرات البيئة ---------------------------- */

const PORT = Number(process.env.PORT);

if (!process.env.PORT || !Number.isFinite(PORT) || PORT <= 0) {
  fail('متغيّر PORT مش متظبط. البانل بيحدد البورت تلقائيًا — تأكد إنه موجود في متغيّرات البيئة.');
}

if (!process.env.DATABASE_URL) {
  fail(
    'متغيّر DATABASE_URL مش متظبط. لازم يكون مسار ملف SQLite، مثال:\n' +
      '      DATABASE_URL="file:/home/container/elshehab-data/elshehab.db"'
  );
}

if (!process.env.UPLOAD_DIR) {
  log('تنبيه: UPLOAD_DIR مش متظبط — هستخدم ./elshehab-data/uploads');
}

if (!process.env.BASE_URL) {
  log('تنبيه: BASE_URL مش متظبط — هستخدم http://localhost:' + PORT);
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
    return { build: true, reason: 'مفيش نسخة بناء موجودة (.next/BUILD_ID مش موجود)' };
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
    return { build: true, reason: 'المصدر اتغيّر بعد آخر بناء' };
  }

  return { build: false, reason: 'البناء الموجود محدّث' };
}

/* ------------------------------- 3) التنفيذ ------------------------------- */

function run(command, args, label) {
  log(label);
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
  if (result.status !== 0) {
    fail(`فشل: ${label} (كود الخروج ${result.status}). شوف الرسالة اللي فوق.`);
  }
}

function main() {
  console.log('');
  log(`منصة الشهاب — بدء التشغيل على البورت ${PORT}`);
  console.log('');

  // قاعدة البيانات: ترقية المخطط لو فيه migrations (آمنة ومتكررة)
  if (fs.existsSync(path.join(ROOT, 'prisma', 'migrations'))) {
    run(process.execPath, [path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'], 'تحديث قاعدة البيانات (prisma migrate deploy)');
  }

  const decision = needsBuild();
  if (decision.build) {
    log(`بناء جديد مطلوب: ${decision.reason}`);
    run(process.execPath, [NEXT_BIN, 'build'], 'بناء المشروع (next build) — بياخد دقيقة أو دقيقتين');
    log('خلص البناء.');
  } else {
    log(`هستخدم البناء الموجود: ${decision.reason}.`);
  }

  console.log('');
  log(`تشغيل السيرفر على 0.0.0.0:${PORT}`);

  // next start في نفس العملية الجذرية، وبيفوّر إشارات الإيقاف
  const server = spawn(process.execPath, [NEXT_BIN, 'start', '-H', '0.0.0.0', '-p', String(PORT)], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });

  const stop = (signal) => {
    log(`استلمت ${signal} — بقفل السيرفر.`);
    if (!server.killed) server.kill(signal);
  };

  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));

  server.on('exit', (code) => {
    log(`السيرفر قفل (كود ${code}).`);
    process.exit(code === null ? 0 : code);
  });
}

main();
