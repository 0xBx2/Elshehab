
// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

const p = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const B = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, extra = '') => { if (ok) { pass++; console.log('✔ ' + n); } else { fail++; console.log('✘ ' + n + ' ' + extra); } };
(async () => {
  const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');
  const course = await prisma.course.findFirst({ select: { id: true } });
  const fixture = await createTestStudent(prisma, { enrollIn: course.id });
  const student = { id: fixture.id };
  const enrollment = await prisma.enrollment.findFirst({ where: { userId: student.id }, select: { id: true, expiresAt: true, courseId: true } });
  const beforeNotes = await prisma.notification.count({ where: { userId: student.id, type: 'subscription' } });
  // اشتراك بينتهي بعد يومين
  await prisma.enrollment.update({ where: { id: enrollment.id }, data: { expiresAt: new Date(Date.now() + 2 * 864e5) } });
  await prisma.notification.deleteMany({ where: { userId: student.id, type: 'subscription' } });
  try {
    const b = await p.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const c = await b.createBrowserContext(); const pg = await c.newPage();
    await pg.setViewport({ width: 1280, height: 950 });
    await pg.goto(B + '/login', { waitUntil: 'networkidle2' }); await s(900);
    await pg.type('input[name="identifier"]', fixture.phone); await pg.type('input[name="password"]', fixture.password);
    await Promise.all([pg.waitForNavigation({ waitUntil: 'networkidle2' }), pg.click('button[type=submit]')]); await s(700);
    await pg.goto(B + '/dashboard', { waitUntil: 'networkidle2' }); await s(1200);
    const afterFirst = await prisma.notification.findMany({ where: { userId: student.id, type: 'subscription' }, select: { title: true, body: true, dedupeKey: true } });
    check('تذكير انتهاء الاشتراك اتكتب', afterFirst.length === 1, JSON.stringify(afterFirst));
    check('التذكير فيه عدد الأيام والتاريخ', /يومين/.test(afterFirst[0]?.body || '') && /2026/.test(afterFirst[0]?.body || ''), afterFirst[0]?.body);
    // فتح الصفحة تاني: مفيش تكرار
    await pg.goto(B + '/dashboard', { waitUntil: 'networkidle2' }); await s(1200);
    await pg.reload({ waitUntil: 'networkidle2' }); await s(1200);
    const afterRepeat = await prisma.notification.count({ where: { userId: student.id, type: 'subscription' } });
    check('فتح اللوحة كذا مرة مبيعملش تكرار', afterRepeat === 1, String(afterRepeat));
    // الطالب بيشوفه في الإشعارات
    await pg.goto(B + '/notifications', { waitUntil: 'networkidle2' }); await s(900);
    const text = await pg.evaluate(() => document.body.innerText);
    check('التذكير ظاهر في صفحة الإشعارات', /قرب يخلص/.test(text));
    // كتم نوع «اشتراك» وبعدين مسح التذكير: ميجيش تاني
    await pg.evaluate(() => {
      const form = document.querySelector('.notif-prefs-body');
      form.querySelector('input[value="subscription"]').checked = true;
      form.requestSubmit();
    });
    await s(2000);
    await prisma.notification.deleteMany({ where: { userId: student.id, type: 'subscription' } });
    await pg.goto(B + '/dashboard', { waitUntil: 'networkidle2' }); await s(1200);
    const mutedCount = await prisma.notification.count({ where: { userId: student.id, type: 'subscription' } });
    check('بعد الكتم مفيش تذكير جديد', mutedCount === 0, String(mutedCount));
    const pref = await prisma.notificationPref.findUnique({ where: { userId: student.id }, select: { muted: true } });
    check('التفضيل اتحفظ في القاعدة', String(pref?.muted || '').includes('subscription'), JSON.stringify(pref));
    await pg.screenshot({ path: '/downloads/notif-prefs.png' });
    // رجّع التفضيلات والاشتراك زي ما كانوا
    await prisma.notificationPref.deleteMany({ where: { userId: student.id } });
    await b.close();
  } finally {
    await prisma.enrollment.update({ where: { id: enrollment.id }, data: { expiresAt: enrollment.expiresAt } });
    await prisma.notification.deleteMany({ where: { userId: student.id, type: 'subscription' } });
    const now = await prisma.notification.count({ where: { userId: student.id, type: 'subscription' } });
    check('التنضيف رجّع الحالة زي الأول', now === 0 && (await prisma.notificationPref.count({ where: { userId: student.id } })) === 0, String(now));
    console.log('beforeNotes was', beforeNotes);
    const removed = await removeTestStudent(prisma, student.id);
    check('حساب الاختبار اتشال من القاعدة', removed === 1, String(removed));
  }
  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error('ERR', e.message); await prisma.$disconnect(); process.exit(1); });
