'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار التدفق الكامل للتحقق بخطوتين في المتصفح:
 * دخول بكلمة السر → صفحة الكود → كود غلط مرفوض → كود صح يدخل → كود استرداد يدخل.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const CHROME = '/usr/bin/google-chrome';
const s = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

async function login(page, phone, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(1200);
  await page.type('input[name="identifier"]', phone);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.evaluate(() => document.querySelector('button[type=submit]').click()),
  ]);
  await s(1200);
}

(async () => {
  const tf = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'two-factor.js')).href);
  const { codeAt } = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'totp.js')).href);
  const STAMP = String(Date.now()).slice(-6);
  let browser = null;
  let admin = null;

  try {
    const password = `2fa-pass-${STAMP}`;
    admin = await prisma.user.create({
      data: {
        name: `أدمن متصفح ${STAMP}`,
        phone: `0177${STAMP}0`.slice(0, 11),
        role: 'admin',
        passwordHash: bcrypt.hashSync(password, 4),
        isActive: true,
        mustChangePassword: false,
        emailVerified: true,
      },
    });

    const start = await tf.startEnrolment(admin);
    const activated = await tf.activateEnrolment(admin, codeAt(start.secret, Math.floor(Date.now() / 1000)));
    check('التفعيل اشتغل قبل اختبار المتصفح', activated.ok === true);

    browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

    // 1) كلمة السر لوحدها مايفتحش
    let context = await browser.createBrowserContext();
    let page = await context.newPage();
    await login(page, admin.phone, password);
    check('بعد كلمة السر بيتبعت لصفحة الكود', page.url().includes('/login/2fa'), page.url());

    const blocked = await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    await s(800);
    check('/admin مقفول قبل الكود', page.url().includes('/login'), `${blocked?.status()} ${page.url()}`);

    // 2) كود غلط
    await page.goto(`${BASE}/login/2fa`, { waitUntil: 'networkidle2' }).catch(() => {});
    await s(800);
    if (!page.url().includes('/login/2fa')) {
      // الكوكي المؤقت لسه موجود؛ لو الصفحة رجعتنا للدخول يبقى ده فشل حقيقي
      check('صفحة الكود متاحة بعد كلمة السر', false, page.url());
    }
    await page.type('input[name="code"]', '000000');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
      page.evaluate(() => document.querySelector('button[type=submit]').click()),
    ]);
    await s(1200);
    const wrongText = await page.evaluate(() => document.body.innerText);
    check('كود غلط بيعرض رسالة', /مش صح|اتستخدم/.test(wrongText), wrongText.slice(0, 120));
    check('كود غلط مابيدخلش', !page.url().includes('/admin'), page.url());

    // 3) كود صح
    await page.evaluate(() => { document.querySelector('input[name="code"]').value = ''; });
    await page.type('input[name="code"]', codeAt(start.secret, Math.floor(Date.now() / 1000)));
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
      page.evaluate(() => document.querySelector('button[type=submit]').click()),
    ]);
    await s(1500);
    check('كود صح بيدخل لوحة التحكم', page.url().includes('/admin'), page.url());
    const adminText = await page.evaluate(() => document.body.innerText);
    check('الصفحة اللي فتحت هي لوحة التحكم', /نظرة عامة|لوحة التحكم/.test(adminText), adminText.slice(0, 100));
    await context.close();

    // 4) كود استرداد
    context = await browser.createBrowserContext();
    page = await context.newPage();
    await login(page, admin.phone, password);
    check('الدخول التاني كمان بيطلب الكود', page.url().includes('/login/2fa'), page.url());
    await page.type('input[name="code"]', activated.recoveryCodes[0]);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
      page.evaluate(() => document.querySelector('button[type=submit]').click()),
    ]);
    await s(1500);
    check('كود استرداد بيدخل', page.url().includes('/admin'), page.url());
    await context.close();

    // 5) التفعيل من الشاشة نفسها: سر جديد، كود، وأكواد الاسترداد بتظهر مرة واحدة
    const fresh = await prisma.user.create({
      data: {
        name: `أدمن تفعيل ${STAMP}`,
        phone: `0179${STAMP}0`.slice(0, 11),
        role: 'admin',
        passwordHash: bcrypt.hashSync(password, 4),
        isActive: true,
        mustChangePassword: false,
        emailVerified: true,
      },
    });
    try {
      context = await browser.createBrowserContext();
      page = await context.newPage();
      await login(page, fresh.phone, password);
      await page.goto(`${BASE}/admin/security`, { waitUntil: 'networkidle2' });
      await s(1000);
      check('صفحة الأمان بتقول متوقف في الأول', /متوقف/.test(await page.evaluate(() => document.body.innerText)));

      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
        page.evaluate(() => {
          // زر «ابدأ التفعيل» بالتحديد: أول فورم في الصفحة هو فورم الخروج في الهيدر
          const btn = [...document.querySelectorAll('button[type=submit]')].find((b) => b.innerText.includes('ابدأ التفعيل'));
          btn.click();
        }),
      ]);
      await s(1200);
      const shownSecret = await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('p[dir="ltr"]')];
        const hit = nodes.find((n) => /^[A-Z2-7]{16,}$/.test(n.innerText.trim()));
        return hit ? hit.innerText.trim() : '';
      });
      check('السر ظهر على الشاشة', shownSecret.length >= 16, shownSecret);

      const row = await prisma.user.findUnique({ where: { id: fresh.id } });
      check('السر اللي على الشاشة هو اللي في القاعدة', row.totpPendingSecret === shownSecret);
      check('التفعيل لسه ما اشتغلش', row.totpEnabledAt === null);

      await page.type('input[name="code"]', codeAt(shownSecret, Math.floor(Date.now() / 1000)));
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
        page.evaluate(() => document.querySelector('input[name="code"]').closest('form').querySelector('button[type=submit]').click()),
      ]);
      await s(1500);
      const afterText = await page.evaluate(() => document.body.innerText);
      check('التفعيل اتم من الشاشة', /اتفعّل|مفعّل/.test(afterText), afterText.slice(0, 120));
      const codeCount = await page.evaluate(() => [...document.querySelectorAll('span')].filter((n) => /^[0-9A-F]{5}-[0-9A-F]{5}$/.test(n.innerText.trim())).length);
      check('10 أكواد استرداد ظاهرة مرة واحدة', codeCount === 10, String(codeCount));
      const freshRow = await prisma.user.findUnique({ where: { id: fresh.id } });
      check('التفعيل اتسجل في القاعدة', Boolean(freshRow.totpEnabledAt) && Boolean(freshRow.totpSecret));
      await context.close();
    } finally {
      await prisma.twoFactorTicket.deleteMany({ where: { userId: fresh.id } });
      await prisma.session.deleteMany({ where: { userId: fresh.id } });
      await prisma.auditLog.deleteMany({ where: { targetId: fresh.id } });
      await prisma.user.delete({ where: { id: fresh.id } }).catch(() => {});
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (admin) {
      await prisma.twoFactorTicket.deleteMany({ where: { userId: admin.id } });
      await prisma.session.deleteMany({ where: { userId: admin.id } });
      await prisma.auditLog.deleteMany({ where: { targetId: admin.id } });
      await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\n${pass} نجح · ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
