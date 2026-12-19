'use strict';

/**
 * نسخ احتياطي واسترجاع لقاعدة البيانات.
 *
 *   node scripts/backup.js export [--out DIR] [--keep N]   تصدير كامل + بصمة تحقق
 *   node scripts/backup.js verify FILE                     التحقق من سلامة نسخة
 *   node scripts/backup.js restore FILE --yes              استرجاع (بعد نسخة أمان تلقائية)
 *   node scripts/backup.js compare A B                     مقارنة نسختين: أعداد + عينة سجلات
 *
 * النسخة ملف واحد مضغوط فيه كل الجداول + الأعداد + بصمة SHA-256.
 * التصدير والاسترجاع بيشتغلوا على DATABASE_URL الحالي، فتقدر تجرب الاسترجاع
 * على نسخة منفصلة من الداتابيز قبل ما تلمس الأصل.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const FORMAT = 'elshehab-backup';
const VERSION = 2;
const SUPPORTED_VERSIONS = [1, 2];

// ترتيب الجداول مهم: الأب قبل الابن في التصدير والاسترجاع، والعكس في المسح
const MODELS = [
  'user',
  'course',
  'lesson',
  'material',
  'exam',
  'question',
  'assignment',
  'setting',
  'code',
  'enrollment',
  'lessonProgress',
  'lessonView',
  'attempt',
  'submission',
  'notification',
  'walletEntry',
  'topupRequest',
  'lessonPurchase',
  'parentLink',
  'redemption',
  'session',
  'auditLog',
  'lawYear',
  // اتضافوا بعد ما الجداول دي دخلت المنصة — لو مش موجودين هنا، الاسترجاع بيضيّعهم
  'labItem',
  'lessonChapter',
  'lessonQuestion',
  'lessonQuestionAnswer',
  'lessonBookmark',
  'lessonNote',
  'studyPlanItem',
  'notificationPref',
];

const TABLE_NAMES = {
  user: 'User',
  course: 'Course',
  lesson: 'Lesson',
  material: 'Material',
  exam: 'Exam',
  question: 'Question',
  assignment: 'Assignment',
  setting: 'Setting',
  code: 'Code',
  enrollment: 'Enrollment',
  lessonProgress: 'LessonProgress',
  lessonView: 'LessonView',
  attempt: 'Attempt',
  submission: 'Submission',
  notification: 'Notification',
  walletEntry: 'WalletEntry',
  topupRequest: 'TopupRequest',
  lessonPurchase: 'LessonPurchase',
  parentLink: 'ParentLink',
  redemption: 'Redemption',
  session: 'Session',
  auditLog: 'AuditLog',
  lawYear: 'LawYear',
  labItem: 'LabItem',
  lessonChapter: 'LessonChapter',
  lessonQuestion: 'LessonQuestion',
  lessonQuestionAnswer: 'LessonQuestionAnswer',
  lessonBookmark: 'LessonBookmark',
  lessonNote: 'LessonNote',
  studyPlanItem: 'StudyPlanItem',
  notificationPref: 'NotificationPref',
};

// عينة ثابتة للتحقق: أول صف من الجداول المهمة (بمعرّف مرتب) لازم يبقى زي ما هو
const SAMPLE_KEYS = ['user', 'course', 'lesson', 'exam', 'question', 'attempt', 'submission', 'notification', 'walletEntry', 'lawYear'];

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
}

function flag(name) {
  return process.argv.includes(`--${name}`);
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

async function counts() {
  const out = {};
  for (const model of MODELS) out[TABLE_NAMES[model]] = await prisma[model].count();
  return out;
}

async function sample() {
  const out = {};
  for (const model of SAMPLE_KEYS) {
    const row = await prisma[model].findFirst({ orderBy: { id: 'asc' } });
    out[TABLE_NAMES[model]] = row ? sha256(JSON.stringify(row)) : null;
  }
  return out;
}

async function dump() {
  const tables = {};
  for (const model of MODELS) {
    tables[TABLE_NAMES[model]] = await prisma[model].findMany();
  }
  return tables;
}

function readBackup(file) {
  const raw = fs.readFileSync(file);
  const text = zlib.gunzipSync(raw).toString('utf8');
  const data = JSON.parse(text);
  if (data.format !== FORMAT) throw new Error(`مش ملف نسخة احتياطية من المنصة: ${data.format}`);
  if (!SUPPORTED_VERSIONS.includes(data.version)) {
    throw new Error(`نسخة الملف ${data.version} مش مدعومة (المتوقع ${SUPPORTED_VERSIONS.join(' أو ')})`);
  }
  // البصمة بتتحسب على المحتوى زي ما هو في الملف، قبل أي تكملة
  const digest = sha256(JSON.stringify({ tables: data.tables, counts: data.counts }));
  if (digest !== data.checksum) throw new Error('بصمة الملف مش مطابقة — الملف اتغيّر أو اتلف');

  // النسخ القديمة (version 1) اتعملت قبل ما جداول المفضلة والملاحظات والفصول تدخل،
  // فبنعتبر الجداول الناقصة فيها فاضية بدل ما نرفض الملف
  if (data.version === 1) {
    for (const model of MODELS) {
      const name = TABLE_NAMES[model];
      if (!Array.isArray(data.tables[name])) data.tables[name] = [];
      if (typeof data.counts?.[name] !== 'number') data.counts = { ...(data.counts || {}), [name]: 0 };
    }
  }
  return { data, digest };
}

function countMismatch(tables) {
  const problems = [];
  for (const model of MODELS) {
    const name = TABLE_NAMES[model];
    const rows = tables[name];
    if (!Array.isArray(rows)) problems.push(`${name}: الجدول مش موجود في الملف`);
  }
  return problems;
}

/* --------------------------------- التصدير --------------------------------- */

async function exportBackup() {
  const outDir = path.resolve(arg('out', process.env.BACKUP_DIR || path.join(process.cwd(), 'backups')));
  fs.mkdirSync(outDir, { recursive: true });

  const tables = await dump();
  const tableCounts = {};
  for (const model of MODELS) tableCounts[TABLE_NAMES[model]] = tables[TABLE_NAMES[model]].length;

  const payload = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    database: (process.env.DATABASE_URL || '').replace(/^file:/, ''),
    tables,
    counts: tableCounts,
  };
  payload.checksum = sha256(JSON.stringify({ tables, counts: tableCounts }));

  const body = JSON.stringify(payload);
  const file = path.join(outDir, `elshehab-backup-${stamp()}.json.gz`);
  fs.writeFileSync(file, zlib.gzipSync(Buffer.from(body, 'utf8'), { level: 9 }));

  // التحقق فورًا بعد الكتابة: نقرأ الملف من جديد ونتأكد إنه سليم ومطابق
  const check = readBackup(file);
  const problems = countMismatch(check.data.tables);
  const sameCounts = MODELS.every((model) => check.data.tables[TABLE_NAMES[model]].length === tableCounts[TABLE_NAMES[model]]);
  if (problems.length || !sameCounts) throw new Error(`النسخة مش سليمة: ${problems.join(' · ') || 'الأعداد مش مطابقة'}`);

  // الاحتفاظ بآخر N نسخ بس
  const keep = Number(arg('keep', 14));
  const files = fs.readdirSync(outDir).filter((name) => name.startsWith('elshehab-backup-') && name.endsWith('.json.gz')).sort();
  const removed = [];
  while (files.length > keep) {
    const old = files.shift();
    fs.unlinkSync(path.join(outDir, old));
    removed.push(old);
  }

  const rows = Object.values(tableCounts).reduce((sum, value) => sum + value, 0);
  return { file, bytes: fs.statSync(file).size, counts: tableCounts, rows, checksum: payload.checksum, removed };
}

/* --------------------------------- الاسترجاع --------------------------------- */

async function wipe() {
  for (const model of [...MODELS].reverse()) {
    await prisma[model].deleteMany({});
  }
}

async function restoreBackup(file) {
  const { data, digest } = readBackup(file);
  const problems = countMismatch(data.tables);
  if (problems.length) throw new Error(problems.join(' · '));

  const target = (process.env.DATABASE_URL || '').replace(/^file:/, '');
  if (!flag('yes')) {
    throw new Error(`الاسترجاع بيمسح كل البيانات الحالية في ${target}.\nراجع الملف الأول، وبعدين شغّل تاني بـ --yes.`);
  }

  // نسخة أمان من الحالة الحالية قبل أي مسح
  const safetyDir = path.resolve(arg('safety-dir', path.join(process.cwd(), 'backups')));
  fs.mkdirSync(safetyDir, { recursive: true });
  const beforeTables = await dump();
  const beforeCounts = {};
  for (const model of MODELS) beforeCounts[TABLE_NAMES[model]] = beforeTables[TABLE_NAMES[model]].length;
  const safety = {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    database: target,
    kind: 'pre-restore',
    tables: beforeTables,
    counts: beforeCounts,
  };
  safety.checksum = sha256(JSON.stringify({ tables: beforeTables, counts: beforeCounts }));
  const safetyFile = path.join(safetyDir, `pre-restore-${stamp()}.json.gz`);
  fs.writeFileSync(safetyFile, zlib.gzipSync(Buffer.from(JSON.stringify(safety), 'utf8'), { level: 9 }));

  await wipe();

  const inserted = {};
  for (const model of MODELS) {
    const name = TABLE_NAMES[model];
    const rows = data.tables[name];
    inserted[name] = 0;
    // صف واحد صف واحد عشان لو فيه صف غلط نعرف هو فين بالظبط
    for (const row of rows) {
      await prisma[model].create({ data: row });
      inserted[name] += 1;
    }
  }

  const after = await counts();
  const mismatches = [];
  for (const model of MODELS) {
    const name = TABLE_NAMES[model];
    if (after[name] !== data.counts[name]) mismatches.push(`${name}: الملف ${data.counts[name]} · بعد الاسترجاع ${after[name]}`);
  }

  return {
    file,
    checksum: digest,
    safetyFile,
    restored: after,
    mismatches,
    ok: mismatches.length === 0,
  };
}

/* --------------------------------- التحقق --------------------------------- */

async function verifyBackup(file) {
  const { data, digest } = readBackup(file);
  const problems = countMismatch(data.tables);
  for (const model of MODELS) {
    const name = TABLE_NAMES[model];
    if (problems.length) break;
    if (data.tables[name].length !== data.counts[name]) problems.push(`${name}: العدد في الملف ${data.counts[name]} والصفوف ${data.tables[name].length}`);
  }
  return { file, checksum: digest, createdAt: data.createdAt, counts: data.counts, problems, ok: problems.length === 0 };
}

/* --------------------------------- المقارنة --------------------------------- */

async function compareBackups(fileA, fileB) {
  const a = readBackup(fileA).data;
  const b = readBackup(fileB).data;
  const diffs = [];
  for (const model of MODELS) {
    const name = TABLE_NAMES[model];
    const ca = a.counts[name] ?? -1;
    const cb = b.counts[name] ?? -1;
    if (ca !== cb) diffs.push(`${name}: ${ca} ≠ ${cb}`);
  }

  const samples = {};
  for (const model of SAMPLE_KEYS) {
    const name = TABLE_NAMES[model];
    const pick = (tables) => {
      const rows = [...(tables[name] || [])].sort((x, y) => String(x.id).localeCompare(String(y.id)));
      return rows[0] ? sha256(JSON.stringify(rows[0])) : null;
    };
    const ha = pick(a.tables);
    const hb = pick(b.tables);
    samples[name] = ha === hb ? 'مطابق' : 'مختلف';
    if (ha !== hb) diffs.push(`${name}: عينة السجل مختلفة`);
  }

  return { a: fileA, b: fileB, countsMatch: diffs.length === 0, samples, diffs };
}

/* --------------------------------- التشغيل --------------------------------- */

async function main() {
  const command = process.argv[2];
  const file = process.argv[3] && !process.argv[3].startsWith('--') ? path.resolve(process.argv[3]) : null;

  if (command === 'export') {
    console.log(JSON.stringify(await exportBackup(), null, 1));
  } else if (command === 'verify') {
    if (!file) throw new Error('اكتب مسار الملف: node scripts/backup.js verify backups/xxx.json.gz');
    console.log(JSON.stringify(await verifyBackup(file), null, 1));
  } else if (command === 'restore') {
    if (!file) throw new Error('اكتب مسار الملف: node scripts/backup.js restore backups/xxx.json.gz --yes');
    console.log(JSON.stringify(await restoreBackup(file), null, 1));
  } else if (command === 'compare') {
    const second = process.argv[4];
    if (!file || !second) throw new Error('اكتب ملفين: node scripts/backup.js compare a.json.gz b.json.gz');
    console.log(JSON.stringify(await compareBackups(file, path.resolve(second)), null, 1));
  } else if (command === 'counts') {
    console.log(JSON.stringify({ database: (process.env.DATABASE_URL || '').replace(/^file:/, ''), counts: await counts(), sample: await sample() }, null, 1));
  } else {
    console.log('الاستخدام: node scripts/backup.js export | verify FILE | restore FILE --yes | compare A B | counts');
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(`✘ ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
