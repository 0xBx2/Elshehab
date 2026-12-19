'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار أمان: رؤوس الحماية، كوكي الجلسة، حراسة صفحات الأدمن،
 * حد محاولات الدخول، وتخزين توكن الجلسة مشفّر.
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
  await s(700);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(800);
  return page.url();
}

(async () => {
  let student = null;
  let admin = null;
  let browser = null;

  try {
    student = await createTestStudent(prisma, {});
    const adminPhone = `0155${STAMP}7`.slice(0, 11);
    const adminPass = `sec-admin-${STAMP}`;
    admin = await prisma.user.create({
      data: {
        name: `أدمن أمان ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });

    // 1) رؤوس الحماية على الصفحة العامة
    const home = await fetch(`${BASE}/`);
    const csp = home.headers.get('content-security-policy') || '';
    check('الصفحة فيها CSP', csp.includes("default-src 'self'"), csp.slice(0, 60));
    check('CSP بتمنع التأطير', csp.includes("frame-ancestors 'none'"));
    check('X-Frame-Options = DENY', home.headers.get('x-frame-options') === 'DENY', home.headers.get('x-frame-options') || '');
    check('nosniff موجود', home.headers.get('x-content-type-options') === 'nosniff');
    check('مفيش x-powered-by', !home.headers.get('x-powered-by'), home.headers.get('x-powered-by') || '');
    check('Referrer-Policy مضبوط', (home.headers.get('referrer-policy') || '').includes('strict-origin'));

    // 2) صفحات الأدمن للزائر: تحويل لتسجيل الدخول مش محتوى
    const anon = await fetch(`${BASE}/admin/students`, { redirect: 'manual' });
    const anonLocation = anon.headers.get('location') || '';
    check('زائر على /admin/students بيتحول', [302, 307, 303].includes(anon.status) && anonLocation.includes('/login'), `status=${anon.status} loc=${anonLocation}`);

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

    // 3) الطالب مش بيدخل صفحة أدمن
    const sctx = await browser.createBrowserContext();
    const spage = await sctx.newPage();
    await spage.setViewport({ width: 1280, height: 950 });
    await login(spage, student.phone, student.password);
    const res = await spage.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle2' });
    await s(500);
    const text = await bodyText(spage);
    check('الطالب مش شايف صفحة الأدمن', !spage.url().includes('/admin/students') || text.includes('مش مسموح') || res.status() === 403, spage.url());

    // 4) كوكي الجلسة: httpOnly + sameSite، والتوكن المخزّن مش هو نفسه
    const cookies = await spage.cookies();
    const session = cookies.find((c) => c.name === 'elshehab_session');
    check('كوكي الجلسة httpOnly', !!session && session.httpOnly === true, JSON.stringify(session || {}));
    check('كوكي الجلسة sameSite=Lax', !!session && String(session.sameSite).toLowerCase() === 'lax', session ? session.sameSite : '');
    const stored = await prisma.session.findFirst({ where: { userId: student.id }, orderBy: { expiresAt: 'desc' } });
    check('التوكن مش مخزّن خام', !!stored && stored.token !== session.value, 'التوكن الخام موجود في القاعدة');
    check('المخزّن هاش sha256 (64 hex)', !!stored && /^[a-f0-9]{64}$/.test(stored.token), stored ? stored.token.slice(0, 10) : '');

    // 5) حد محاولات الدخول: 10 محاولات غلط على نفس الحساب وبعدها يتقفل
    const limctx = await browser.createBrowserContext();
    const lpage = await limctx.newPage();
    await lpage.setViewport({ width: 1280, height: 950 });
    let blockedAt = null;
    await lpage.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
    await s(700);
    for (let i = 1; i <= 12; i += 1) {
      // نفضّي الخانات ونكتب تاني — الفورم بيرجع فاضي بعد كل محاولة فاشلة
      await lpage.evaluate(() => {
        document.querySelectorAll('input[name="identifier"], input[name="password"]').forEach((el) => {
          el.value = '';
        });
      });
      await lpage.type('input[name="identifier"]', student.phone);
      await lpage.type('input[name="password"]', `wrong-${i}`);
      await lpage.evaluate(() => {
        document.querySelector('input[name="password"]').closest('form').querySelector('button[type="submit"]').click();
      });
      await s(800);
      const pageText = await bodyText(lpage);
      if (/كتير|استنى/.test(pageText)) { blockedAt = i; break; }
    }
    check('محاولات الدخول الغلط بتتقفل', blockedAt !== null && blockedAt <= 12, `blockedAt=${blockedAt}`);

    // 6) رفع ملف: الطالب ممنوع، والزائر ممنوع
    const uploadAsStudent = await spage.evaluate(async (base) => {
      const response = await fetch(`${base}/api/admin/upload?kind=video`, { method: 'POST', body: 'x' });
      return response.status;
    }, BASE);
    check('الطالب ممنوع من الرفع', [401, 403].includes(uploadAsStudent), `status=${uploadAsStudent}`);

    // 7) الأدمن: امتداد ممنوع يترفض
    const actx = await browser.createBrowserContext();
    const apage = await actx.newPage();
    await apage.setViewport({ width: 1280, height: 950 });
    await login(apage, adminPhone, adminPass);
    // نفس اللي الفورم بيعمله: POST عادي على الراوت بـ back=/admin
    const adminCookies = await apage.cookies();
    const cookieHeader = adminCookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const form = new FormData();
    form.append('file', new Blob(['#!/bin/sh\n'], { type: 'application/x-sh' }), 'evil.sh');
    const badRes = await fetch(`${BASE}/api/admin/upload?kind=video&back=${encodeURIComponent('/admin')}`, {
      method: 'POST',
      body: form,
      headers: { cookie: cookieHeader },
      redirect: 'manual',
    });
    const badUrl = decodeURIComponent(badRes.headers.get('location') || '');
    check('امتداد ممنوع بيترفض برسالة عربية', /err=/.test(badUrl) && /نوع الملف مش مسموح/.test(badUrl), badUrl.slice(0, 160));

    const wrongType = new FormData();
    wrongType.append('file', new Blob(['not multipart'], { type: 'text/plain' }), 'x.mp4');
    const plainRes = await fetch(`${BASE}/api/admin/upload?kind=video&back=${encodeURIComponent('/admin')}`, {
      method: 'POST',
      body: 'raw-bytes',
      headers: { cookie: cookieHeader, 'content-type': 'text/plain' },
      redirect: 'follow',
    });
    const plainText = await plainRes.text();
    check('طلب مش form-data بيترفض', /form-data/.test(plainText), plainText.slice(0, 120));

    // 8) الخروج بيقفل الجلسة في القاعدة
    const before = await prisma.session.count({ where: { userId: student.id } });
    await spage.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle2' });
    await s(400);
    await spage.evaluate(() => {
      const button = document.querySelector('button[aria-label="تسجيل الخروج"]');
      if (button) button.click();
    });
    await s(1500);
    const after = await prisma.session.count({ where: { userId: student.id } });
    check('الخروج بيشيل الجلسة', after < before, `before=${before} after=${after}`);
  } catch (error) {
    fail += 1;
    console.log(`✘ استثناء: ${error.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    if (admin) {
      await prisma.session.deleteMany({ where: { userId: admin.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: admin.id } }).catch(() => {});
    }
    await prisma.$disconnect();
    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exit(fail ? 1 : 0);
  }
})();
