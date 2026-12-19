'use strict';

/**
 * أدوات صيانة (بتشتغل من الطرفية، مش من الموقع):
 *
 *   node scripts/maintenance.js scan            عرض بس: ملفات مرفوعة مش مربوطة بأي حصة
 *   node scripts/maintenance.js scan --apply    مسح الملفات اليتيمة
 *   node scripts/maintenance.js logs            عرض حجم سجلات الأخطاء
 *   node scripts/maintenance.js logs --apply    تقليم السجل لأحدث 400 سطر
 *
 * الافتراضي دايمًا «عرض بس». المسح مابيحصلش غير بـ --apply،
 * والملفات الأحدث من --min-age-hours (24 ساعة افتراضيًا) بتتساب،
 * عشان ملف بيتحمّل دلوقتي ومحدش ربطه بحصة لسه ما يتمسحش.
 */

const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || path.join('..', 'elshehab-data', 'uploads'));
}

function logDir() {
  return path.resolve(process.env.LOG_DIR || 'elshehab-data/logs');
}

/**
 * جرد كل حتة في قاعدة البيانات بتخزّن اسم ملف مرفوع في مجلد الرفع.
 * لازم تتطابق مع كل كاتب للمجلد، وإلا المسح ممكن يشيل ملف شغال:
 *   app/api/admin/upload/route.js  → Lesson.videoFile · Material.fileName
 *   lib/actions/wallet.js          → TopupRequest.screenshot
 * (Submission.imageUrl موجود في الـschema بس مفيش كود بيكتبه دلوقتي، وبنحميه برضه.)
 */
const FILE_SOURCES = [
  { model: 'Lesson', field: 'videoFile', writtenBy: 'app/api/admin/upload/route.js (نوع video)' },
  { model: 'Material', field: 'fileName', writtenBy: 'app/api/admin/upload/route.js (نوع material)' },
  { model: 'TopupRequest', field: 'screenshot', writtenBy: 'lib/actions/wallet.js (إثبات التحويل)' },
  { model: 'Submission', field: 'imageUrl', writtenBy: 'مفيش كاتب حاليًا — محمي احتياطي' },
];

/** أسماء الملفات المرفوعة اللي قاعدة البيانات بتشاور عليها. */
async function referencedFiles() {
  const names = new Set();
  const add = (value) => {
    const text = String(value || '').trim();
    if (!text) return;
    if (/^https?:\/\//i.test(text)) return; // لينك خارجي مش ملف على القرص
    names.add(path.basename(text));
  };

  const lessons = await prisma.lesson.findMany({ select: { videoFile: true } });
  for (const row of lessons) add(row.videoFile);

  const materials = await prisma.material.findMany({ select: { fileName: true } });
  for (const row of materials) add(row.fileName);

  const topups = await prisma.topupRequest.findMany({ select: { screenshot: true } });
  for (const row of topups) add(row.screenshot);

  const submissions = await prisma.submission.findMany({ select: { imageUrl: true } });
  for (const row of submissions) add(row.imageUrl);

  return names;
}

function human(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} م.ب`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} ك.ب`;
  return `${bytes} بايت`;
}

async function scan({ apply = false, minAgeHours = 24, backupConfirmed = false } = {}) {
  if (apply && !backupConfirmed) {
    // المسح على بيانات حقيقية ممنوع من غير تأكيد إن فيه نسخة احتياطية اتاخدت
    throw new Error('المسح محتاج --i-have-a-backup مع نسخة احتياطية متأخد قبل كده، وشوف العرض الأول.');
  }
  const dir = uploadDir();
  const refs = await referencedFiles();
  if (!fs.existsSync(dir)) {
    return { dir, total: 0, orphans: [], freed: 0, deleted: 0, kept: 0 };
  }
  const cutoff = Date.now() - minAgeHours * 3600 * 1000;
  const orphans = [];
  let kept = 0;
  let total = 0;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    total += 1;
    if (refs.has(name)) continue;
    if (stat.mtimeMs > cutoff) { kept += 1; continue; }
    orphans.push({ name, size: stat.size });
  }
  let freed = 0;
  let deleted = 0;
  if (apply) {
    for (const item of orphans) {
      try {
        fs.unlinkSync(path.join(dir, item.name));
        deleted += 1;
        freed += item.size;
      } catch {
        /* ملف اتشال في نفس اللحظة؟ مش مشكلة */
      }
    }
  }
  return { dir, total, orphans, freed: apply ? freed : orphans.reduce((sum, o) => sum + o.size, 0), deleted, kept };
}

async function logs({ apply = false, keepLines = 400 } = {}) {
  const dir = logDir();
  if (!fs.existsSync(dir)) return { dir, files: [], trimmed: 0 };
  const files = [];
  let trimmed = 0;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (!stat.isFile()) continue;
    const lines = fs.readFileSync(full, 'utf8').split('\n').filter(Boolean);
    files.push({ name, size: stat.size, lines: lines.length });
    // بنقلّم لو الملف كبر أوي (أكبر من 512 ك.ب) أو عدد سطوره بقى ضعف الحد
    if (apply && (stat.size > 512 * 1024 || lines.length > keepLines * 2)) {
      fs.writeFileSync(full, `${lines.slice(-keepLines).join('\n')}\n`);
      trimmed += 1;
    }
  }
  return { dir, files, trimmed };
}

function parseArgs(argv) {
  const out = {
    command: argv[0] || 'scan',
    apply: argv.includes('--apply'),
    backupConfirmed: argv.includes('--i-have-a-backup'),
    minAgeHours: 24,
    keepLines: 400,
  };
  const ageIndex = argv.indexOf('--min-age-hours');
  if (ageIndex > -1 && argv[ageIndex + 1]) out.minAgeHours = Number(argv[ageIndex + 1]);
  const keepIndex = argv.indexOf('--keep-lines');
  if (keepIndex > -1 && argv[keepIndex + 1]) out.keepLines = Number(argv[keepIndex + 1]);
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === 'scan') {
    const result = await scan(args);
    console.log(`مجلد الرفع: ${result.dir}`);
    console.log('بيتحمي من الجرد ده:');
    for (const src of FILE_SOURCES) console.log(`  - ${src.model}.${src.field} ← ${src.writtenBy}`);
    console.log(`ملفات: ${result.total} · يتيمة: ${result.orphans.length} · حجمها: ${human(result.freed)} · مسيبة (أحدث من ${args.minAgeHours} ساعة): ${result.kept}`);
    for (const item of result.orphans.slice(0, 50)) console.log(`  - ${item.name} (${human(item.size)})`);
    if (args.apply) console.log(`اتمسح: ${result.deleted} ملف · اتحرر: ${human(result.freed)}`);
    else if (result.orphans.length) console.log('دي عرض بس. عشان تمسح: --apply --i-have-a-backup');
    return;
  }
  if (args.command === 'logs') {
    const result = await logs(args);
    console.log(`مجلد السجلات: ${result.dir}`);
    for (const file of result.files) console.log(`  - ${file.name}: ${human(file.size)} · ${file.lines} سطر`);
    if (args.apply) console.log(`اتقلّم: ${result.trimmed} ملف`);
    return;
  }
  console.error(`أمر مش معروف: ${args.command} (المتاح: scan, logs)`);
  process.exitCode = 2;
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(`فشل: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { scan, logs, referencedFiles, FILE_SOURCES };
