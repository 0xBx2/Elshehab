'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات الأكواد: كود لسنة دراسية، الطالب بيختار الحصة، مرة واحدة، ومحدش من سنة تانية
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || process.env.E2E_BASE || 'http://127.0.0.1:3111';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const ADMIN = [process.env.E2E_ADMIN_PHONE || '01000000001', process.env.E2E_ADMIN_PASSWORD || 'admin12345'];
let pass = 0, fail = 0;
const check = (n, ok, extra = '') => { if (ok) { pass += 1; console.log(`✔ ${n}`); } else { fail += 1; console.log(`✘ ${n} ${extra}`); } };

async function login(page, phone, password) {
  const client = await page.createCDPSession();
  await client.send('Network.clearBrowserCookies');
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await page.type('input[name="identifier"]', phone);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20000 }),
    page.click('.auth-card form button[type="submit"]'),
  ]);
}

async function makeStudent(grade, tag) {
  const phone = `012${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 9)}`;
  return prisma.user.create({
    data: {
      name: `طالب كود ${tag}`,
      phone,
      passwordHash: await bcrypt.hash('student12345', 10),
      role: 'student',
      grade,
      // بوابة التحقق: الحساب لازم يكون متأكد عشان يشوف الحصص ويصرف كود
      phoneVerified: true,
      emailVerified: true,
      isActive: true,
      parentCode: `CD${phone.slice(-7)}`,
    },
  });
}

(async () => {
  const users = [];
  let paidLesson = null;
  const codes = [];
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    // 1) الأدمن يولّد أكواد لسنة 2 من الواجهة
    await login(page, ADMIN[0], ADMIN[1]);
    await page.goto(`${BASE}/admin/codes`, { waitUntil: 'networkidle2' });
    await page.select('select[name="year"]', '2');
    await page.$eval('input[name="count"]', (el) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, '3');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.evaluate(() => document.querySelector('input[name="count"]')?.closest('form')?.requestSubmit());
    await new Promise((r) => setTimeout(r, 2500));
    const fresh = await prisma.code.findMany({ where: { scope: 'year', year: '2' }, orderBy: { createdAt: 'desc' }, take: 3 });
    fresh.forEach((c) => codes.push(c.id));
    check('الأدمن ولّد 3 أكواد لسنة 2', fresh.length === 3, String(fresh.length));
    check('الأكواد عشوائية بدون حروف متلخبطة', fresh.every((c) => /^[A-HJ-NP-Z2-9]{12}$/.test(c.code)), fresh.map((c) => c.code).join(','));
    check('الكود مربوط بسنة وبيتصرف مرة واحدة', fresh.every((c) => c.year === '2' && c.maxUses === 1 && c.scope === 'year'));

    const code = fresh[0];

    // 2) طالب سنة 1 يحاول يستخدمه → مرفوض
    const wrongYear = await makeStudent('1', 'سنة غلط'); users.push(wrongYear.id);
    await login(page, wrongYear.phone, 'student12345');
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', code.code);
    await page.evaluate(() => document.querySelector('input[name="code"]')?.closest('form')?.requestSubmit());
    await new Promise((r) => setTimeout(r, 2000));
    const wrongBody = await page.evaluate(() => document.body.innerText);
    check('كود سنة تانية مرفوض', wrongBody.includes('سنة دراسية تانية'), wrongBody.slice(0, 120));
    const failedLog = await prisma.auditLog.findFirst({ where: { action: 'code.redeem_failed', targetId: code.id }, orderBy: { createdAt: 'desc' } });
    check('المحاولة الفاشلة متسجلة', Boolean(failedLog));

    // 3) طالب سنة 2: يشوف الحصص ويختار واحدة
    // القايمة بتعرض الحصص المدفوعة بس (isFree: false و price > 0)،
    // وكورس الديمو فيه حصة مجانية واحدة — فبنعمل حصة مدفوعة للاختبار.
    const demoCourse = await prisma.course.findFirst({ where: { grade: '2', isPublished: true }, select: { id: true } });
    if (!demoCourse) throw new Error('مفيش كورس منشور لسنة 2 في قاعدة الاختبار');
    paidLesson = await prisma.lesson.create({
      data: {
        courseId: demoCourse.id,
        title: 'حصة مدفوعة للاختبار',
        summary: 'اختبار صرف الكود',
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        duration: 10,
        price: 150,
        isFree: false,
        sortOrder: 90,
      },
    });
    const rightYear = await makeStudent('2', 'سنة صح'); users.push(rightYear.id);
    await login(page, rightYear.phone, 'student12345');
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', code.code);
    await page.evaluate(() => document.querySelector('input[name="code"]')?.closest('form')?.requestSubmit());
    await page.waitForFunction(() => document.querySelectorAll('input[name="lessonId"]').length > 0, { timeout: 15000 }).catch(() => {});
    const options = await page.$$eval('input[name="lessonId"]', (els) => els.map((el) => el.value));
    check('الطالب شاف الحصص المتاحة', options.length > 0, String(options.length));

    const chosen = options[0];
    await page.evaluate(() => {
      const radio = document.querySelector('input[name="lessonId"]');
      if (radio) radio.click();
      radio?.closest('form')?.requestSubmit();
    });
    await page.waitForFunction(() => location.pathname.includes('/lessons/'), { timeout: 20000 }).catch(() => {});
    const bought = await prisma.lessonPurchase.findUnique({ where: { userId_lessonId: { userId: rightYear.id, lessonId: chosen } } });
    const used = await prisma.code.findUnique({ where: { id: code.id } });
    check('الحصة اتفتحت للطالب', Boolean(bought));
    check('الكود اتصرف ومربوط بالطالب والحصة', used.usedAt !== null && used.usedByUserId === rightYear.id && used.usedOnLessonId === chosen);

    // 4) نفس الكود تاني → مرفوض
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', code.code);
    await page.evaluate(() => document.querySelector('input[name="code"]')?.closest('form')?.requestSubmit());
    await new Promise((r) => setTimeout(r, 2000));
    const reuseBody = await page.evaluate(() => document.body.innerText);
    check('الكود مبيتصرفش مرتين', reuseBody.includes('اتستخدم خلاص'), reuseBody.slice(0, 100));

    // 5) كود قديم (على درس كامل) لسه شغال
    const course = await prisma.course.findFirst({ where: { isPublished: true }, select: { id: true } });
    const legacy = await prisma.code.create({
      data: { code: 'LEGACY' + String(Date.now()).slice(-6), scope: 'course', courseId: course.id, maxUses: 1 },
    });
    codes.push(legacy.id);
    const legacyStudent = await makeStudent('3', 'كود قديم'); users.push(legacyStudent.id);
    await login(page, legacyStudent.phone, 'student12345');
    await page.goto(`${BASE}/redeem`, { waitUntil: 'networkidle2' });
    await page.type('input[name="code"]', legacy.code);
    await page.evaluate(() => document.querySelector('input[name="code"]')?.closest('form')?.requestSubmit());
    await page.waitForFunction(() => !location.pathname.endsWith('/redeem'), { timeout: 20000 }).catch(() => {});
    const enrolled = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: legacyStudent.id, courseId: course.id } },
    });
    check('الكود القديم لسه بيفتح الدرس كامل', Boolean(enrolled));
  } finally {
    await browser.close();
    if (paidLesson) await prisma.lesson.deleteMany({ where: { id: paidLesson.id } });
    if (codes.length) await prisma.code.deleteMany({ where: { id: { in: codes } } });
    if (users.length) {
      await prisma.lessonPurchase.deleteMany({ where: { userId: { in: users } } });
      await prisma.enrollment.deleteMany({ where: { userId: { in: users } } });
      await prisma.redemption.deleteMany({ where: { userId: { in: users } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
    await prisma.$disconnect();
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
