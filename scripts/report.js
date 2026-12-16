'use strict';

/**
 * تقرير مجدول على شكل ملف على السيرفر (زي النسخ الاحتياطي بالظبط).
 *
 *   node scripts/report.js weekly                 آخر 7 أيام → reports/
 *   node scripts/report.js weekly --out DIR --keep 14
 *   node scripts/report.js weekly --to 2026-12-16   نهاية الفترة (افتراضيًا النهاردة)
 *
 * اسم الملف بيقول نوع التقرير والفترة اللي بيغطيها:
 *   elshehab-report-weekly-2026-12-09_to_2026-12-16.md
 */

const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
}

/** تاريخ اليوم بتوقيت القاهرة بصيغة YYYY-MM-DD. */
function cairoDate(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function addDays(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const money = (value) => `${(Number(value) || 0).toLocaleString('en-US')} ج.م`;
const num = (value) => (Number(value) || 0).toLocaleString('en-US');

async function buildWeekly({ from, to, start, end }) {
  const [signups, activeViews, completions, attempts, submissions, entries, topups, newEnrollments, lessons] = await Promise.all([
    prisma.user.count({ where: { role: 'student', createdAt: { gte: start, lt: end } } }),
    prisma.lessonView.findMany({ where: { lastAt: { gte: start, lt: end } }, select: { userId: true, lessonId: true, watchSeconds: true } }),
    prisma.lessonProgress.count({ where: { completedAt: { gte: start, lt: end } } }),
    prisma.attempt.findMany({ where: { status: 'submitted', submittedAt: { gte: start, lt: end } }, select: { score: true, exam: { select: { passScore: true } } } }),
    prisma.submission.count({ where: { submittedAt: { gte: start, lt: end } } }),
    prisma.walletEntry.findMany({ where: { createdAt: { gte: start, lt: end } }, select: { amount: true, kind: true } }),
    prisma.topupRequest.count({ where: { status: 'approved', reviewedAt: { gte: start, lt: end } } }),
    prisma.enrollment.count({ where: { createdAt: { gte: start, lt: end } } }),
    prisma.lesson.findMany({ select: { id: true, title: true } }),
  ]);

  const lessonTitle = new Map(lessons.map((lesson) => [lesson.id, lesson.title]));
  const activeStudents = new Set(activeViews.map((view) => view.userId));
  const watchMinutes = Math.round(activeViews.reduce((sum, view) => sum + (view.watchSeconds || 0), 0) / 60);
  const avgScore = attempts.length ? Math.round(attempts.reduce((sum, row) => sum + (row.score || 0), 0) / attempts.length) : null;
  const passed = attempts.filter((row) => (row.score || 0) >= row.exam.passScore).length;

  const byKind = {};
  for (const entry of entries) {
    byKind[entry.kind] = (byKind[entry.kind] || 0) + entry.amount;
  }

  const perLesson = new Map();
  for (const view of activeViews) {
    const row = perLesson.get(view.lessonId) || { minutes: 0, students: new Set() };
    row.minutes += Math.round((view.watchSeconds || 0) / 60);
    row.students.add(view.userId);
    perLesson.set(view.lessonId, row);
  }
  const topLessons = [...perLesson.entries()]
    .map(([id, row]) => ({ title: lessonTitle.get(id) || id, minutes: row.minutes, students: row.students.size }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 5);

  const lines = [
    `# تقرير أسبوعي — ${from} إلى ${to}`,
    '',
    `اتولد: ${new Date().toISOString()}`,
    '',
    '## الأرقام الأساسية',
    '',
    `- طلاب جداد: ${num(signups)}`,
    `- اشتراكات جديدة: ${num(newEnrollments)}`,
    `- طلاب عندهم نشاط: ${num(activeStudents.size)}`,
    `- دقايق مشاهدة: ${num(watchMinutes)}`,
    `- حصص اتكملت: ${num(completions)}`,
    `- محاولات امتحانات: ${num(attempts.length)}${avgScore === null ? '' : ` · متوسط ${num(avgScore)}٪ · نجح ${num(passed)}`}`,
    `- واجبات اتسلّمت: ${num(submissions)}`,
    '',
    '## المحفظة',
    '',
    `- شحن مقبول: ${num(topups)} طلب`,
    `- شحن: ${money(byKind.topup || 0)}`,
    `- إيداع/خصم يدوي: ${money(byKind.admin_credit || 0)}`,
    `- مشتريات: ${money(byKind.purchase || 0)}`,
    `- استردادات: ${money(byKind.refund || 0)}`,
    `- الصافي: ${money(entries.reduce((sum, entry) => sum + entry.amount, 0))}`,
    '',
    '## أكتر 5 حصص مشاهدة',
    '',
    ...(topLessons.length
      ? topLessons.map((row, index) => `${index + 1}. ${row.title} — ${num(row.minutes)} دقيقة · ${num(row.students)} طالب`)
      : ['مفيش مشاهدة في الفترة دي.']),
    '',
  ];

  return lines.join('\n');
}

(async () => {
  const kind = process.argv[2] || 'weekly';
  if (kind !== 'weekly') {
    console.error('الاستخدام: node scripts/report.js weekly [--out DIR] [--keep N] [--to YYYY-MM-DD]');
    process.exit(1);
  }

  const outDir = path.resolve(arg('out', process.env.REPORT_DIR || path.join(process.cwd(), 'reports')));
  const to = /^\d{4}-\d{2}-\d{2}$/.test(String(arg('to', ''))) ? arg('to') : cairoDate(new Date());
  const from = addDays(to, -6);
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${addDays(to, 1)}T00:00:00Z`);

  const body = await buildWeekly({ from, to, start, end });
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `elshehab-report-weekly-${from}_to_${to}.md`);
  fs.writeFileSync(file, `${body}\n`, 'utf8');

  const keep = Math.max(1, Number(arg('keep', 14)) || 14);
  const files = fs.readdirSync(outDir).filter((name) => name.startsWith('elshehab-report-weekly-') && name.endsWith('.md')).sort();
  const removed = [];
  while (files.length > keep) {
    const old = files.shift();
    fs.unlinkSync(path.join(outDir, old));
    removed.push(old);
  }

  console.log(JSON.stringify({ file, period: { from, to }, bytes: fs.statSync(file).size, removed }, null, 1));
  await prisma.$disconnect();
})().catch(async (error) => {
  console.error(`✘ ${error.message}`);
  await prisma.$disconnect();
  process.exit(1);
});
