'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار تحليل أداء الطالب: الأرقام العامة، دقة كل موضوع، نقاط الضعف،
 * والامتحانات والسجل. البيانات بتتزرع بنفس الشكل اللي السيرفر بيكتبه.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(800);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(900);
  return page.url();
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  let admin = null;
  let student = null;
  let exam = null;
  let course = null;
  let browser = null;

  try {
    course = await prisma.course.findFirst({ select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');

    admin = await prisma.user.create({
      data: {
        name: `أدمن تحليل ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    student = await createTestStudent(prisma, { enrollIn: course.id });

    exam = await prisma.exam.create({
      data: {
        courseId: course.id,
        title: `امتحان تحليل ${STAMP}`,
        durationMinutes: 20,
        isPublished: true,
        questions: {
          create: [
            { topic: 'symbols', text: 'س١', options: JSON.stringify(['أ', 'ب']), correctIndex: 0, sortOrder: 0 },
            { topic: 'symbols', text: 'س٢', options: JSON.stringify(['أ', 'ب']), correctIndex: 0, sortOrder: 1 },
            { topic: 'symbols', text: 'س٣', options: JSON.stringify(['أ', 'ب']), correctIndex: 0, sortOrder: 2 },
            { topic: 'mole', text: 'س٤', options: JSON.stringify(['أ', 'ب']), correctIndex: 0, sortOrder: 3 },
            { topic: 'mole', text: 'س٥', options: JSON.stringify(['أ', 'ب']), correctIndex: 0, sortOrder: 4 },
            { topic: 'mole', text: 'س٦', options: JSON.stringify(['أ', 'ب']), correctIndex: 0, sortOrder: 5 },
          ],
        },
      },
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    });

    const [q1, q2, q3, q4, q5, q6] = exam.questions;
    // محاولة أولى: رموز ١/٣ · مول ٢/٣
    const firstAnswers = { [q1.id]: 0, [q2.id]: 1, [q3.id]: 1, [q4.id]: 0, [q5.id]: 0, [q6.id]: 1 };
    // محاولة تانية: رموز ١/٣ · مول ٣/٣
    const secondAnswers = { [q1.id]: 0, [q2.id]: 1, [q3.id]: 1, [q4.id]: 0, [q5.id]: 0, [q6.id]: 0 };

    await prisma.attempt.create({
      data: {
        examId: exam.id,
        userId: student.id,
        status: 'submitted',
        submittedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        score: 3,
        total: 6,
        answers: JSON.stringify(firstAnswers),
      },
    });
    await prisma.attempt.create({
      data: {
        examId: exam.id,
        userId: student.id,
        status: 'submitted',
        submittedAt: new Date(Date.now() - 60 * 60 * 1000),
        score: 4,
        total: 6,
        answers: JSON.stringify(secondAnswers),
      },
    });

    const lesson = await prisma.lesson.findFirst({ where: { courseId: course.id }, select: { id: true } });
    if (lesson) {
      await prisma.lessonView.create({
        data: { userId: student.id, lessonId: lesson.id, watchSeconds: 900, finished: true, lastAt: new Date() },
      });
    }

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 1000 });

    const url = await login(page, adminPhone, adminPass);
    check('الأدمن دخل', /\/admin/.test(url), url);

    await page.goto(`${BASE}/admin/students/${student.id}`, { waitUntil: 'networkidle2' });
    await s(900);
    const text = await page.evaluate(() => document.body.innerText);
    check('صفحة التحليل بتفتح', text.includes(student.name), text.slice(0, 200));

    // الأرقام العامة
    check('عدد المحاولات 2', /محاولات مصححة\s*2/.test(text), text.slice(0, 400));
    check('متوسط الدرجات محسوب (59٪)', text.includes('59٪'), text.slice(0, 400));
    check('أعلى درجة 67٪', text.includes('67٪'), text.slice(0, 400));
    check('دقايق المشاهدة 15', /دقايق مشاهدة\s*15/.test(text), text.slice(0, 400));
    check('الحصة المكتملة ظاهرة', /حصص مكتملة\s*1/.test(text), text.slice(0, 400));

    // نقاط الضعف والدقة لكل موضوع
    check('موضوع الرموز ظهر كنقطة ضعف', /نقاط الضعف[\s\S]{0,400}رموز وصيغ/.test(text), text.slice(0, 600));
    check('دقة الرموز 33٪', text.includes('33٪'), text.slice(0, 600));
    check('المول ظهر كأقوى موضوع', /أقوى المواضيع[\s\S]{0,200}المول والحسابات/.test(text), text.slice(0, 800));
    check('دقة المول 83٪', text.includes('83٪'), text.slice(0, 800));

    const rows = await page.evaluate(() => [...document.querySelectorAll('table.table tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ').trim()));
    check('جدول الدقة فيه صفين (موضوعين)', rows.filter((row) => /رموز|المول/.test(row)).length >= 2, JSON.stringify(rows.slice(0, 5)));
    check('الامتحان ظاهر في جدول الامتحانات', rows.some((row) => row.includes(exam.title)), JSON.stringify(rows.slice(0, 5)));

    // السجل
    check('السجل فيه الامتحان والحصة', /آخر النشاط[\s\S]{0,600}امتحان/.test(text) && /آخر النشاط[\s\S]{0,600}حصة/.test(text), text.slice(-600));

    // ── نفس المحاولة لازم تظهر بنفس التاريخ في الجدول وفي السجل
    const pinned = new Date('2026-12-18T01:30:00+02:00');
    await prisma.attempt.create({
      data: {
        examId: exam.id,
        userId: student.id,
        status: 'submitted',
        submittedAt: pinned,
        score: 1,
        total: 6,
        answers: JSON.stringify(secondAnswers),
      },
    });
    await page.goto(`${BASE}/admin/students/${student.id}`, { waitUntil: 'networkidle2' });
    await s(900);
    const dates = await page.evaluate(() => {
      const cell = (tr) => [...tr.children].map((td) => td.innerText.replace(/\s+/g, ' ').trim());
      const row = [...document.querySelectorAll('table.table tbody tr')]
        .map(cell)
        .find((cells) => cells.some((value) => value.includes('1/6')));
      const entry = [...document.querySelectorAll('.timeline li')]
        .map((li) => [...li.children].map((node) => node.innerText.replace(/\s+/g, ' ').trim()))
        .find((cells) => cells.some((value) => value.includes('1/6')));
      return {
        rowDate: row ? row[row.length - 2] : null,
        timelineDate: entry ? entry[entry.length - 1] : null,
      };
    });
    const expected = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(pinned);
    check('جدول الامتحانات بيعرض تاريخ المحاولة', dates.rowDate === expected, `${JSON.stringify(dates.rowDate)} ≠ ${JSON.stringify(expected)}`);
    check('السجل بيعرض نفس التاريخ بالظبط', dates.timelineDate === expected, `${JSON.stringify(dates.timelineDate)} ≠ ${JSON.stringify(expected)}`);
    check('الجدول والسجل متفقين على نفس اليوم', Boolean(dates.rowDate) && dates.rowDate === dates.timelineDate, `${JSON.stringify(dates.rowDate)} vs ${JSON.stringify(dates.timelineDate)}`);

    await page.screenshot({ path: '/downloads/admin-student-analytics.png', fullPage: true });

    // لينك التحليل من صفحة الطلاب
    await page.goto(`${BASE}/admin/students?q=${student.phone}`, { waitUntil: 'networkidle2' });
    await s(800);
    const link = await page.evaluate((id) => Boolean(document.querySelector(`a[href="/admin/students/${id}"]`)), student.id);
    check('لينك «تحليل الأداء» موجود في صفحة الطلاب', link);

    // طالب من غير أسئلة مصنّفة: رسالة واضحة بدل تحليل فاضي
    const plain = await createTestStudent(prisma, { enrollIn: course.id });
    await page.goto(`${BASE}/admin/students/${plain.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    const plainText = await page.evaluate(() => document.body.innerText);
    check('طالب من غير بيانات: رسالة إن مفيش أسئلة متصنّفة', /مفيش أسئلة متصنّفة|لسه مفيش امتحانات/.test(plainText), plainText.slice(0, 400));
    await removeTestStudent(prisma, plain.id);

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 4).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (exam) await prisma.exam.deleteMany({ where: { id: exam.id } }).catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
