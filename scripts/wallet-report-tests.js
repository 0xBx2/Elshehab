'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/**
 * اختبار تقرير المحفظة والاسترداد والتصدير:
 * حساب الفترة بتوقيت القاهرة، استرداد شراء حقيقي (فلوس بترجع وملكية بتتلغي، ومفيش استرداد مرتين)،
 * وصفحة التقرير وملفات CSV.
 */

const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
const { refundPurchaseTx, purchaseLessonTx, balanceOf } = require('../lib/wallet-core.js');
const { periodFromQuery, cairoStart, cairoDateString, WALLET_KINDS } = require('../lib/wallet-report.js');
const { csvCell, csvText } = require('../lib/csv.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const ADMIN = { phone: '01000000001', password: 'admin12345' };
const STAMP = Date.now();

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) {
    pass += 1;
    console.log(`✔ ${name}`);
  } else {
    fail += 1;
    console.log(`✘ ${name} ${extra}`);
  }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  /* ------------------------------ حسابات الفترة ------------------------------ */

  const today = cairoDateString();
  const def = periodFromQuery({});
  check('الفترة الافتراضية بتبدأ أول الشهر', def.from === `${today.slice(0, 7)}-01`, def.from);
  check('الفترة الافتراضية بتخلص النهاردة', def.to === today, def.to);
  check('آخر الفترة بعد بدايتها', def.end > def.start);

  const winter = cairoStart('2026-01-15');
  const summer = cairoStart('2026-07-15');
  check('بداية اليوم بتوقيت القاهرة شتاءً = 22:00 UTC اليوم اللي قبله', winter.toISOString() === '2026-01-14T22:00:00.000Z', winter.toISOString());
  check('بداية اليوم بتوقيت القاهرة صيفًا = 21:00 UTC اليوم اللي قبله', summer.toISOString() === '2026-07-14T21:00:00.000Z', summer.toISOString());

  const custom = periodFromQuery({ from: '2026-03-01', to: '2026-03-31' });
  check('فترة مخصصة بتتقرأ صح', custom.from === '2026-03-01' && custom.end.getTime() === cairoStart('2026-04-01').getTime());
  const bogus = periodFromQuery({ from: 'مش تاريخ', to: '2026-13-99' });
  check('تاريخ غلط بيرجع للافتراضي مش بيكسر الصفحة', bogus.from === `${today.slice(0, 7)}-01`);
  check('أنواع الحركات ليها أسماء عربية', Object.values(WALLET_KINDS).every((label) => /[\u0600-\u06FF]/.test(label)));

  /* --------------------------------- الـ CSV --------------------------------- */

  check('CSV بيهرب الفاصلة', csvCell('أ,ب') === '"أ,ب"');
  check('CSV بيهرب علامة التنصيص', csvCell('قال "أهلاً"') === '"قال ""أهلاً"""');
  check('CSV بيهرب السطر الجديد', csvCell('سطر\nتاني') === '"سطر\nتاني"');
  check('CSV بيبدأ بـ BOM عشان إكسل', csvText(['أ'], [['ب']]).charCodeAt(0) === 0xfeff);

  /* ------------------------- استرداد شراء على بيانات حقيقية ------------------------- */

  const course = await prisma.course.findFirst({ select: { id: true, title: true } });
  const lesson = await prisma.lesson.create({
    data: { courseId: course.id, title: `حصة استرداد ${STAMP}`, price: 50, sortOrder: 999 },
  });
  const uiLesson = await prisma.lesson.create({
    data: { courseId: course.id, title: `حصة استرداد واجهة ${STAMP}`, price: 30, sortOrder: 998 },
  });
  const student = await prisma.user.create({
    data: {
      name: `طالب استرداد ${STAMP}`,
      phone: `0199${String(STAMP).slice(-7)}`,
      passwordHash: 'x',
      role: 'student',
      grade: '2',
    },
  });

  try {
    await prisma.walletEntry.create({
      data: { userId: student.id, amount: 100, kind: 'topup', reason: 'شحن اختبار', refType: 'test_topup', refId: `t-${STAMP}` },
    });
    check('الرصيد بعد الشحن 100', (await balanceOf(prisma, student.id)) === 100);

    const bought = await purchaseLessonTx(prisma, { userId: student.id, lessonId: lesson.id });
    check('الشراء نجح', bought.ok === true, JSON.stringify(bought));
    check('الرصيد بعد الشراء 50', (await balanceOf(prisma, student.id)) === 50);
    const purchase = await prisma.walletEntry.findFirst({ where: { userId: student.id, kind: 'purchase' } });
    check('حركة الشراء متسجلة بمرجع الحصة', purchase?.refType === 'lesson' && purchase?.refId === lesson.id);
    check('ملكية الحصة اتسجلت', (await prisma.lessonPurchase.count({ where: { userId: student.id, lessonId: lesson.id } })) === 1);

    const refunded = await refundPurchaseTx(prisma, { entryId: purchase.id, actorId: null, reason: 'اختبار استرداد' });
    check('الاسترداد نجح', refunded.ok === true, JSON.stringify(refunded));
    check('الفلوس رجعت للرصيد', (await balanceOf(prisma, student.id)) === 100);
    check('ملكية الحصة اتلغت', (await prisma.lessonPurchase.count({ where: { userId: student.id, lessonId: lesson.id } })) === 0);
    const refundEntry = await prisma.walletEntry.findFirst({ where: { userId: student.id, kind: 'refund' } });
    check('حركة الاسترداد مربوطة بحركة الشراء', refundEntry?.refType === 'refund_of' && refundEntry?.refId === purchase.id);
    check('حركة الاسترداد موجبة بمبلغ الشراء', refundEntry?.amount === 50);

    const again = await refundPurchaseTx(prisma, { entryId: purchase.id, actorId: null });
    check('استرداد تاني لنفس الحركة مرفوض', again.ok === false && again.code === 'ALREADY_REFUNDED', JSON.stringify(again));
    check('الرصيد ماتغيرش بعد المحاولة المرفوضة', (await balanceOf(prisma, student.id)) === 100);

    const notPurchase = await refundPurchaseTx(prisma, { entryId: refundEntry.id, actorId: null });
    check('الاسترداد على حركة مش شراء مرفوض', notPurchase.ok === false && notPurchase.code === 'NOT_PURCHASE', JSON.stringify(notPurchase));

    // شراء تاني مارددناهوش، عشان نختبر زر الاسترداد في الصفحة نفسها
    const uiPurchase = await purchaseLessonTx(prisma, { userId: student.id, lessonId: uiLesson.id });
    check('شراء تاني للاختبار من الواجهة', uiPurchase.ok === true, JSON.stringify(uiPurchase));

    /* ------------------------------ صفحة التقرير ------------------------------ */

    const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    try {
      const context = await browser.createBrowserContext();
      const page = await context.newPage();
      await page.setViewport({ width: 1280, height: 950 });
      await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
      await sleep(900);
      await page.type('input[name="identifier"]', ADMIN.phone);
      await page.type('input[name="password"]', ADMIN.password);
      await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);
      await sleep(700);

      await page.goto(`${BASE}/admin/wallet/report`, { waitUntil: 'networkidle2' });
      await sleep(900);
      const pageData = await page.evaluate(() => ({
        stats: [...document.querySelectorAll('.report-stat')].map((el) => el.textContent.trim()),
        rows: [...document.querySelectorAll('.table tbody tr')].length,
        hasRange: Boolean(document.querySelector('.report-range')),
        refundForms: document.querySelectorAll('.refund-form').length,
      }));
      check('التقرير بيفتح وفيه فورم الفترة', pageData.hasRange);
      check('التقرير فيه إجماليات لكل نوع', pageData.stats.length >= 5, JSON.stringify(pageData.stats));
      check('التقرير بيعرض حركات الفترة', pageData.rows > 0, String(pageData.rows));
      check('فيه زر استرداد للشراء اللي لسه ماتردش', pageData.refundForms > 0, String(pageData.refundForms));
      await page.screenshot({ path: '/downloads/wallet-report.png', fullPage: false });

      // الاسترداد من الواجهة نفسها — على صف الطالب الاختباري بالتحديد مش أول صف في الجدول
      const targeted = await page.evaluate((name) => {
        const rows = [...document.querySelectorAll('tbody tr')];
        const row = rows.find((tr) => tr.innerText.includes(name) && tr.querySelector('.refund-form'));
        if (!row) return false;
        const form = row.querySelector('.refund-form');
        form.querySelector('input[name="reason"]').value = 'استرداد من الاختبار';
        form.requestSubmit();
        return true;
      }, student.name);
      check('زر الاسترداد موجود على صف الطالب الاختباري', targeted === true);
      await sleep(2500);
      const afterRefund = await page.evaluate(() => ({
        url: location.href,
        ok: document.querySelector('.form-ok')?.textContent || '',
        err: document.querySelector('.form-err')?.textContent || '',
        refundedChips: document.querySelectorAll('.chip-teal').length,
      }));
      check('الاسترداد من الواجهة نجح', /تم استرداد/.test(afterRefund.ok), JSON.stringify(afterRefund));
      const uiRefund = await prisma.walletEntry.findFirst({ where: { userId: student.id, kind: 'refund', reason: 'استرداد من الاختبار' } });
      check('الاسترداد من الواجهة اتسجل في القاعدة', Boolean(uiRefund));
      check('ملكية الحصة التانية اتلغت كمان', (await prisma.lessonPurchase.count({ where: { userId: student.id } })) === 0);
      check('رسالة النجاح ظهرت مع الفترة محفوظة في اللينك', /from=/.test(afterRefund.url) && !/\?ok=[^&]*\?/.test(afterRefund.url), afterRefund.url);

      // ملفات CSV
      const csvs = await page.evaluate(async () => {
        const get = async (url) => {
          const res = await fetch(url, { credentials: 'include' });
          const text = await res.text();
          return { status: res.status, type: res.headers.get('content-type'), first: text.split('\r\n')[0], lines: text.split('\r\n').length };
        };
        return {
          wallet: await get('/api/admin/wallet-report'),
          students: await get('/api/admin/students'),
        };
      });
      check('CSV المحفظة بيرجع 200 ونوعه CSV', csvs.wallet.status === 200 && /text\/csv/.test(csvs.wallet.type || ''), JSON.stringify(csvs.wallet));
      check('CSV المحفظة فيه رأس الأعمدة العربي', /الطالب/.test(csvs.wallet.first), csvs.wallet.first);
      check('CSV المحفظة فيه سطور بيانات', csvs.wallet.lines > 2, String(csvs.wallet.lines));
      check('CSV الطلاب بيرجع 200 وفيه رأس الأعمدة', csvs.students.status === 200 && /الموبايل/.test(csvs.students.first), JSON.stringify(csvs.students));
      const exam = await prisma.exam.findFirst({ select: { id: true } });
      const examCsv = await page.evaluate(async (examId) => {
        const res = await fetch(`/api/admin/exam-results?examId=${examId}`, { credentials: 'include' });
        const text = await res.text();
        return { status: res.status, first: text.split('\r\n')[0], lines: text.split('\r\n').length };
      }, exam.id);
      check('CSV نتايج الامتحان بيرجع 200 وفيه رأس الأعمدة', examCsv.status === 200 && /الدرجة/.test(examCsv.first), JSON.stringify(examCsv));
      check('CSV نتايج الامتحان فيه سطور', examCsv.lines > 2, String(examCsv.lines));
      const noExam = await page.evaluate(async () => (await fetch('/api/admin/exam-results?examId=nope')).status);
      check('CSV امتحان مش موجود بيرجع 404', noExam === 404, String(noExam));

      // الزائر مش بيقدر ينزّل
      const anon = await browser.createBrowserContext();
      const anonPage = await anon.newPage();
      const anonStatus = await anonPage.evaluate(async () => (await fetch('/api/admin/students')).status).catch(() => 'blocked');
      check('الزائر ممنوع من تصدير الطلاب', anonStatus === 403 || anonStatus === 'blocked', String(anonStatus));
      await anon.close();
    } finally {
      await browser.close();
    }
  } finally {
    await prisma.walletEntry.deleteMany({ where: { userId: student.id } });
    await prisma.lessonPurchase.deleteMany({ where: { userId: student.id } });
    await prisma.lesson.deleteMany({ where: { id: { in: [lesson.id, uiLesson.id] } } });
    await prisma.user.deleteMany({ where: { id: student.id } });
    const leftovers = await prisma.walletEntry.count({ where: { reason: { contains: String(STAMP) } } });
    check('مفيش بيانات اختبار سايبة', leftovers === 0, String(leftovers));
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (error) => {
  console.error(`ERR ${error.message}`);
  await prisma.$disconnect();
  process.exit(1);
});
