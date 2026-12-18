'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار إيصال المحفظة:
 * الطالب يفتح إيصال حركته ويشوف المبلغ والرصيد بعد الحركة،
 * ميقدرش يفتح إيصال حد تاني، والأدمن يقدر يفتح أي إيصال.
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
const bodyText = (page) => page.evaluate(() => document.body.innerText);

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
  let admin = null;
  let student = null;
  let other = null;
  let browser = null;

  try {
    const adminPhone = `0155${STAMP}1`.slice(0, 11);
    const adminPass = `admin-pass-${STAMP}`;
    admin = await prisma.user.create({
      data: {
        name: `أدمن إيصال ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    student = await createTestStudent(prisma, {});
    other = await createTestStudent(prisma, {});

    // حركتين للطالب: شحن 150 وشراء 40 — الإيصال بتاع الشراء لازم يقول رصيد 110
    const topup = await prisma.walletEntry.create({
      data: { userId: student.id, amount: 150, kind: 'topup', reason: 'شحن تجريبي' },
    });
    await s(60);
    const buy = await prisma.walletEntry.create({
      data: { userId: student.id, amount: -40, kind: 'purchase', reason: 'شراء حصة تجريبية' },
    });
    await prisma.walletEntry.create({
      data: { userId: other.id, amount: 999, kind: 'topup', reason: 'حركة طالب تاني' },
    });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

    // الطالب
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1280, height: 950 });
    await login(page, student.phone, student.password);

    await page.goto(`${BASE}/wallet`, { waitUntil: 'networkidle2' });
    await s(900);
    const hasLinks = await page.evaluate(() => document.querySelectorAll('a[href^="/wallet/receipt/"]').length);
    check('صفحة المحفظة فيها لينكات إيصالات', hasLinks >= 2, `عدد=${hasLinks}`);

    await page.goto(`${BASE}/wallet/receipt/${buy.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    let text = await bodyText(page);
    check('الإيصال بيفتح للطالب', page.url().includes(`/wallet/receipt/${buy.id}`), page.url());
    check('الإيصال فيه السبب', text.includes('شراء حصة تجريبية'));
    check('الإيصال فيه المبلغ بالسالب', text.includes('-40'));
    check('الإيصال فيه الرصيد بعد الحركة 110', text.includes('110'));

    await page.goto(`${BASE}/wallet/receipt/${topup.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    text = await bodyText(page);
    check('إيصال أول حركة رصيده 150', text.includes('150'));

    // إيصال طالب تاني — لازم 404
    const foreign = await prisma.walletEntry.findFirst({ where: { userId: other.id } });
    const res = await page.goto(`${BASE}/wallet/receipt/${foreign.id}`, { waitUntil: 'networkidle2' });
    await s(500);
    check('طالب ميقدرش يفتح إيصال حد تاني', res.status() === 404, `status=${res.status()}`);

    // الأدمن
    const actx = await browser.createBrowserContext();
    const apage = await actx.newPage();
    await apage.setViewport({ width: 1280, height: 950 });
    await login(apage, adminPhone, adminPass);
    const ares = await apage.goto(`${BASE}/wallet/receipt/${foreign.id}`, { waitUntil: 'networkidle2' });
    await s(700);
    check('الأدمن بيفتح إيصال أي طالب', ares.status() === 200, `status=${ares.status()}`);

    // زائر مش مسجل — يتحول للدخول
    const gctx = await browser.createBrowserContext();
    const gpage = await gctx.newPage();
    const gres = await gpage.goto(`${BASE}/wallet/receipt/${buy.id}`, { waitUntil: 'networkidle2' });
    await s(600);
    check('زائر بيتحول لتسجيل الدخول', gpage.url().includes('/login'), gpage.url());

    // إيصال مش موجود
    const nres = await apage.goto(`${BASE}/wallet/receipt/does-not-exist`, { waitUntil: 'networkidle2' });
    await s(400);
    check('إيصال مش موجود بيرجع 404', nres.status() === 404, `status=${nres.status()}`);
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    for (const st of [student, other]) {
      if (st) await removeTestStudent(prisma, st.id).catch(() => {});
    }
    if (admin) await prisma.walletEntry.deleteMany({ where: { userId: admin.id } }).catch(() => {});
    if (admin) await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
