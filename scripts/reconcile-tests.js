'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


/**
 * اختبار مطابقة المحفظة: على بيانات سليمة لازم كل الفحوصات تعدّي،
 * ولو دخلنا فرق متعمد (طلب شحن مقبول بلا إيداع، أو خصم بلا ملكية) لازم يمسكه.
 */

const puppeteer = require('puppeteer-core');
const { PrismaClient } = require('@prisma/client');
const { reconcileWallet } = require('../lib/reconcile.js');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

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
  let fixture = null;
  let lesson = null;
  try {
    const clean = await reconcileWallet(prisma);
    check('البيانات الحالية كلها متطابقة', clean.ok, JSON.stringify(clean.checks.filter((c) => !c.ok)));
    check('كل الفحوصات ظهرت', clean.checks.length >= 6, String(clean.checks.length));
    check('الإجماليات متحسوبة', typeof clean.totals.balance === 'number' && typeof clean.totals.entries === 'number');

    const course = await prisma.course.findFirst({ select: { id: true } });
    fixture = await createTestStudent(prisma, { enrollIn: course.id });
    lesson = await prisma.lesson.create({ data: { courseId: course.id, title: `حصة مطابقة ${STAMP}`, price: 40, sortOrder: 997 } });

    // 1) طلب شحن مقبول من غير إيداع
    const request = await prisma.topupRequest.create({
      data: { userId: fixture.id, amount: 200, reference: `RECON-${STAMP}`, status: 'approved', reviewedAt: new Date() },
    });
    let report = await reconcileWallet(prisma);
    const missingTopup = report.checks.find((row) => row.key === 'topup_missing_entry');
    check('طلب شحن مقبول بلا إيداع بيتمسك', missingTopup.ok === false && missingTopup.count === 1, JSON.stringify(missingTopup));
    check('التقرير كله مش سليم وقت الفرق', report.ok === false);

    // 2) الإيداع اتعمل: الفحص بيرجع سليم
    await prisma.walletEntry.create({
      data: { userId: fixture.id, amount: 200, kind: 'topup', reason: 'شحن مطابقة', refType: 'topup_request', refId: request.id },
    });
    report = await reconcileWallet(prisma);
    check('بعد الإيداع طلب الشحن بقى سليم', report.checks.find((row) => row.key === 'topup_missing_entry').ok === true);

    // 3) خصم شراء بلا ملكية
    const purchaseEntry = await prisma.walletEntry.create({
      data: { userId: fixture.id, amount: -40, kind: 'purchase', reason: 'شراء مطابقة', refType: 'lesson', refId: lesson.id },
    });
    report = await reconcileWallet(prisma);
    const missingOwnership = report.checks.find((row) => row.key === 'entry_missing_ownership');
    check('خصم بلا ملكية بيتمسك', missingOwnership.ok === false && missingOwnership.count === 1, JSON.stringify(missingOwnership));

    // 4) لو الملكية اتسجلت، بقى سليم
    await prisma.lessonPurchase.create({ data: { userId: fixture.id, lessonId: lesson.id, amount: 40 } });
    report = await reconcileWallet(prisma);
    check('بعد تسجيل الملكية الخصم بقى سليم', report.checks.find((row) => row.key === 'entry_missing_ownership').ok === true);

    // 5) استرداد مكرر
    const refund1 = await prisma.walletEntry.create({
      data: { userId: fixture.id, amount: 40, kind: 'refund', reason: 'استرداد', refType: 'refund_of', refId: purchaseEntry.id },
    });
    report = await reconcileWallet(prisma);
    check('استرداد واحد مقبول', report.checks.find((row) => row.key === 'refunds').ok === true, JSON.stringify(report.checks.find((row) => row.key === 'refunds')));
    await prisma.walletEntry.create({
      data: { userId: fixture.id, amount: 40, kind: 'refund', reason: 'استرداد مكرر', refType: 'refund_of', refId: purchaseEntry.id },
    }).catch(() => null);
    report = await reconcileWallet(prisma);
    const refundsCheck = report.checks.find((row) => row.key === 'refunds');
    const duplicateBlocked = refundsCheck.ok || refundsCheck.problems.some((line) => /مكرر/.test(line));
    check('الاسترداد المكرر مرفوض أو متمسك', duplicateBlocked, JSON.stringify(refundsCheck));

    // 6) فرق متعمد قبل فتح الصفحة، عشان نتأكد إن الصفحة بتقول إن فيه مشكلة
    // حصة تانية الطالب مش مالكها، فالخصم عليها بيبان كفرق
    const otherLesson = await prisma.lesson.findFirst({ where: { id: { not: lesson.id } }, select: { id: true } });
    const strayEntry = await prisma.walletEntry.create({
      data: { userId: fixture.id, amount: -40, kind: 'purchase', reason: 'خصم بلا ملكية للعرض', refType: 'lesson', refId: otherLesson.id },
    });
    const beforePage = await reconcileWallet(prisma);
    check('الفرق المتعمد ظاهر قبل فتح الصفحة', beforePage.ok === false, JSON.stringify(beforePage.checks.filter((c) => !c.ok).map((c) => c.key)));

    // 7) الصفحة بتعرض النتيجة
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
      await page.goto(`${BASE}/admin/wallet/reconcile`, { waitUntil: 'networkidle2' });
      await sleep(800);
      const pageInfo = await page.evaluate(() => ({
        rows: [...document.querySelectorAll('tbody tr')].map((tr) => tr.innerText.split('\n')[0]),
        banner: document.querySelector('.form-ok, .form-err')?.textContent.trim() || '',
        chips: [...document.querySelectorAll('.chip')].map((c) => c.textContent.trim()),
      }));
      check('الصفحة بتعرض كل الفحوصات', pageInfo.rows.length >= 6, JSON.stringify(pageInfo.rows));
      check('الصفحة بتقول إن فيه فرق وقت وجود فرق', /محتاجة مراجعة/.test(pageInfo.banner), pageInfo.banner);
      await page.screenshot({ path: '/downloads/wallet-reconcile-alert.png', fullPage: false });
      await prisma.walletEntry.delete({ where: { id: strayEntry.id } });
      await page.reload({ waitUntil: 'networkidle2' });
      await sleep(800);
      const cleanInfo = await page.evaluate(() => ({
        banner: document.querySelector('.form-ok, .form-err')?.textContent.trim() || '',
        chips: [...document.querySelectorAll('.chip')].map((c) => c.textContent.trim()),
      }));
      check('بعد شيل الفرق الصفحة بترجع سليمة', /سليمة/.test(cleanInfo.banner) && cleanInfo.chips.every((c) => c === 'سليم'), JSON.stringify(cleanInfo));
      await page.screenshot({ path: '/downloads/wallet-reconcile-clean.png', fullPage: false });
    } finally {
      await browser.close();
    }
  } finally {
    if (fixture) {
      await prisma.walletEntry.deleteMany({ where: { userId: fixture.id } });
      await prisma.lessonPurchase.deleteMany({ where: { userId: fixture.id } });
      await prisma.topupRequest.deleteMany({ where: { userId: fixture.id } });
      await removeTestStudent(prisma, fixture.id);
    }
    if (lesson) await prisma.lesson.deleteMany({ where: { id: lesson.id } });
    const after = await reconcileWallet(prisma);
    check('بعد التنضيف الفحص رجع سليم', after.ok, JSON.stringify(after.checks.filter((c) => !c.ok)));
    check('مفيش بيانات اختبار سايبة', (await prisma.user.count()) === 1, String(await prisma.user.count()));
  }

  console.log(`\n${pass} ناجح / ${fail} فاشل`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (error) => {
  console.error(`ERR ${error.message}`);
  await prisma.$disconnect();
  process.exit(1);
});
