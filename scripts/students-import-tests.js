'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار استيراد الطلاب من CSV على مراحل:
 * ملف غلط، صف فيه مشكلة، رقم مكرر، بريد مكرر، صف بيحاول يعمل أدمن،
 * وملف بيفشل في نص الكتابة (ترنزاكشن) — لازم ميفضلش ولا حساب.
 */

const puppeteer = require('puppeteer-core');
const fs = require('node:fs');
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
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}), page.click('button[type=submit]')]);
  await s(900);
  return page.url();
}

const bodyText = (page) => page.evaluate(() => document.body.innerText);

/** بيدوس على زرار بنصه — أنسب من سلاسل CSS لأن الصفحة فيها أكتر من فورم. */
async function clickText(page, text) {
  const clicked = await page.evaluate((label) => {
    const button = [...document.querySelectorAll('button')].find((node) => node.innerText.includes(label) && !node.disabled);
    if (!button) return false;
    button.click();
    return true;
  }, text);
  if (!clicked) throw new Error(`الزرار «${text}» مش موجود أو متعطّل`);
}

async function waitFor(page, marker, tries = 50) {
  for (let i = 0; i < tries; i += 1) {
    await s(300);
    const text = await bodyText(page);
    if (marker.test(text)) return text;
  }
  return bodyText(page);
}

async function pasteCsv(page, csv) {
  await page.goto(`${BASE}/admin/students/import`, { waitUntil: 'networkidle2' });
  await s(700);
  await page.evaluate((value) => {
    const area = document.querySelector('textarea[name="csv"]');
    area.value = value;
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }, csv);
  await clickText(page, 'راجع الملف');
  return waitFor(page, /المراجعة/);
}

(async () => {
  const adminPhone = `0155${STAMP}0`.slice(0, 11);
  const adminPass = `admin-pass-${STAMP}`;
  // أرقام مصرية صالحة: 11 رقم بالظبط (010 + 6 أرقام الختم + 2 للتمييز)
  const mkPhone = (n) => `010${STAMP}${String(n).padStart(2, '0')}`;
  const phones = {
    good: mkPhone(1),
    good2: mkPhone(2),
    bad: mkPhone(3),
    role: mkPhone(4),
    rollback1: mkPhone(5),
    rollback2: mkPhone(6),
    rollback3: mkPhone(7),
    upload: mkPhone(8),
  };
  const newPhones = Object.values(phones);
  let admin = null;
  let student = null;
  let browser = null;

  try {
    admin = await prisma.user.create({
      data: {
        name: `أدمن استيراد ${STAMP}`,
        phone: adminPhone,
        role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4),
        mustChangePassword: false,
        isActive: true,
      },
    });
    const course = await prisma.course.findFirst({ select: { id: true } });
    student = await createTestStudent(prisma, { enrollIn: course ? course.id : null });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 950 });

    const afterLogin = await login(page, adminPhone, adminPass);
    check('الأدمن دخل', /\/admin/.test(afterLogin), afterLogin);

    // ── ١) ملف مش CSV خالص
    const before = await prisma.user.count();
    let text = await pasteCsv(page, 'foo,bar\n1,2');
    check('ملف من غير أعمدة الاسم والموبايل بيترفض برسالة', /لازم يكون فيه عمود للاسم/.test(text), text.slice(0, 300));
    check('الملف المرفوض ماعملش أي حساب', (await prisma.user.count()) === before);

    // ── ٢) ملف فيه سليم + غلط + مكرر + محاولة أدمن
    const csv = [
      'الاسم,الموبايل,ولي الأمر,الصف,role,isActive,passwordHash',
      `طالب سليم ${STAMP},${phones.good},01111111111,2,student,true,x`,
      `طالب رقمه غلط,12345,,2,student,true,x`,
      `${student.name},${student.phone},,2,student,true,x`,
      `طالب أدمن ${STAMP},${phones.role},,3,admin,true,csvpass123`,
    ].join('\n');

    text = await pasteCsv(page, csv);
    check('المراجعة بتظهر', /المراجعة/.test(text));
    check('الملخص صح (2 جاهز · 1 مكرر · 1 فيه مشكلة)', /2 جاهز · 1 مكرر · 1 فيه مشكلة/.test(text), text.replace(/\s+/g, ' ').slice(0, 400));
    check('الصف الغلط بيقول السبب', /رقم الموبايل مش صحيح/.test(text));
    check('المكرر معلّم إنه هيتخطى', /مسجل بالفعل/.test(text));
    check('صف الأدمن في المراجعة مش مرفوض (الأعمدة الزيادة بتتجاهل)', !/صف مش معروف/.test(text));
    await page.screenshot({ path: '/downloads/students-import-preview.png', fullPage: true });

    await clickText(page, 'اعمل');
    text = await waitFor(page, /النتيجة/);
    check('النتيجة بتظهر', /النتيجة/.test(text), text.slice(0, 300));
    check('اتعمل حسابين (السليم + صف الأدمن كطالب)', /اتعمل 2 حساب/.test(text), text.replace(/\s+/g, ' ').slice(0, 400));

    const passwords = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('table.table tbody tr')];
      return rows
        .map((row) => [...row.children].map((cell) => cell.textContent.trim()))
        .filter((cells) => cells.length === 3 && /^01\d{9}$/.test(cells[1]))
        .map((cells) => ({ name: cells[0], phone: cells[1], password: cells[2] }));
    });
    check('كلمتين سر ظاهرين مرة واحدة', passwords.length === 2, JSON.stringify(passwords));
    check('الباسورد من الأبجدية المقروءة (مفيش 0/O/1/I/L)', passwords.every((row) => !/[01OIL]/.test(row.password)), JSON.stringify(passwords));
    await page.screenshot({ path: '/downloads/students-import-result.png', fullPage: true });

    const good = await prisma.user.findUnique({ where: { phone: phones.good } });
    check('الحساب السليم اتعمل', Boolean(good), phones.good);
    check('الدور طالب ومفعّل والصف اتحول', good && good.role === 'student' && good.isActive === true && good.grade === '2', good ? `${good.role}/${good.isActive}/${good.grade}` : '');
    check('رقم ولي الأمر اتحفظ', good && good.guardianPhone === '01111111111', good && good.guardianPhone);

    const roleRow = await prisma.user.findUnique({ where: { phone: phones.role } });
    check('صف «role=admin» اتعمل طالب مش أدمن', roleRow && roleRow.role === 'student', roleRow ? roleRow.role : 'مفيش حساب');
    check('الباسورد اللي في الملف ماتستخدمش', roleRow && !bcrypt.compareSync('csvpass123', roleRow.passwordHash));

    const goodPassword = passwords.find((row) => row.phone === phones.good);
    const rolePassword = passwords.find((row) => row.phone === phones.role);
    check('المكرر ماتعملش تاني', (await prisma.user.count({ where: { phone: student.phone } })) === 1);
    check('الصف الغلط ماتعملش', (await prisma.user.count({ where: { phone: '12345' } })) === 0);

    // ── ٣) الباسورد المؤقت بيدخل بيه الطالب فعلًا
    const studentContext = await browser.createBrowserContext();
    const studentPage = await studentContext.newPage();
    await studentPage.setViewport({ width: 1280, height: 950 });
    const studentUrl = await login(studentPage, phones.good, goodPassword.password);
    check('الطالب دخل بالباسورد المؤقت', !/\/login/.test(studentUrl), studentUrl);
    await studentContext.close();

    const roleContext = await browser.createBrowserContext();
    const rolePage = await roleContext.newPage();
    await rolePage.setViewport({ width: 1280, height: 950 });
    const roleUrl = await login(rolePage, phones.role, rolePassword.password);
    check('صف الأدمن دخل كطالب عادي', !/\/admin/.test(roleUrl) && !/\/login/.test(roleUrl), roleUrl);
    await rolePage.goto(`${BASE}/admin`, { waitUntil: 'networkidle2' });
    await s(600);
    check('صف الأدمن مابيدخلش لوحة الإدارة', !/\/admin$/.test(rolePage.url()) && !/لوحة الإدارة/.test(await bodyText(rolePage)), rolePage.url());
    await roleContext.close();

    const auditRow = await prisma.auditLog.findFirst({ where: { action: 'students.import_csv' }, orderBy: { createdAt: 'desc' } });
    check('العملية مسجلة في سجل التدقيق', Boolean(auditRow) && /اتعمل 2/.test(auditRow.meta || ''), auditRow ? auditRow.meta : 'مفيش');

    // ── ٤) رقم مكرر جوه نفس الملف
    text = await pasteCsv(page, ['الاسم,الموبايل', `مكرر في الملف ${STAMP},${phones.good2}`, `نفس الرقم ${STAMP},${phones.good2}`].join('\n'));
    check('الرقم المكرر جوه الملف بيتمسك قبل الكتابة', /الرقم مكرر في الملف/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
    check('وفي نفس الوقت صف واحد جاهز', /1 جاهز/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));

    // ── ٥) بريد مستخدم لحساب تاني
    const emailOwner = await prisma.user.create({
      data: {
        name: `صاحب البريد ${STAMP}`,
        phone: mkPhone(9),
        email: `owner-${STAMP}@test.local`,
        role: 'student',
        passwordHash: bcrypt.hashSync('x', 4),
        isActive: true,
      },
    });
    newPhones.push(emailOwner.phone);
    text = await pasteCsv(page, ['الاسم,الموبايل,البريد', `بريد مكرر ${STAMP},${phones.good2},owner-${STAMP}@test.local`].join('\n'));
    check('البريد المستخدم بيتمسك في المراجعة', /البريد مستخدم لحساب تاني/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
    check('والصف مش محسوب جاهز', /0 جاهز/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));

    // ── ٦) الفشل في نص الكتابة: الترنزاكشن لازم يرجّع كل حاجة
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER test_import_boom BEFORE INSERT ON User WHEN NEW.phone = '${phones.rollback3}' BEGIN SELECT RAISE(ABORT, 'boom'); END;`,
    );
    text = await pasteCsv(page, [
      'الاسم,الموبايل',
      `صف أول ${STAMP},${phones.rollback1}`,
      `صف تاني ${STAMP},${phones.rollback2}`,
      `صف بيفشل ${STAMP},${phones.rollback3}`,
    ].join('\n'));
    check('التلاتة جاهزين قبل التنفيذ', /3 جاهز/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
    await clickText(page, 'اعمل');
    text = await waitFor(page, /الاستيراد اتلغى|النتيجة/);
    check('الخطأ بيظهر برسالة واضحة', /الاستيراد اتلغى/.test(text), text.replace(/\s+/g, ' ').slice(0, 400));
    const rolledBack = await prisma.user.count({ where: { phone: { in: [phones.rollback1, phones.rollback2, phones.rollback3] } } });
    check('مفيش ولا حساب من الدفعة اتعمل (rollback)', rolledBack === 0, String(rolledBack));
    await prisma.$executeRawUnsafe('DROP TRIGGER test_import_boom;');

    // ── ٧) نفس الملف بعد إصلاح السبب بيكمل عادي
    await clickText(page, 'اعمل');
    text = await waitFor(page, /النتيجة/);
    check('بعد إصلاح السبب التلاتة اتعملوا', /اتعمل 3 حساب/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
    check('التلاتة في القاعدة فعلًا', (await prisma.user.count({ where: { phone: { in: [phones.rollback1, phones.rollback2, phones.rollback3] } } })) === 3);

    // ── ٨) رفع ملف بأعمدة إنجليزي
    const csvPath = `/tmp/import-${STAMP}.csv`;
    fs.writeFileSync(csvPath, `name,phone,grade\nطالب ملف ${STAMP},${phones.upload},3\n`);
    await page.goto(`${BASE}/admin/students/import`, { waitUntil: 'networkidle2' });
    await s(700);
    const input = await page.$('input[type="file"]');
    await input.uploadFile(csvPath);
    await clickText(page, 'راجع الملف');
    text = await waitFor(page, /المراجعة/);
    check('رفع الملف بيتقرا صح', /1 جاهز/.test(text) && /طالب ملف/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
    await clickText(page, 'اعمل');
    text = await waitFor(page, /النتيجة/);
    const uploaded = await prisma.user.findUnique({ where: { phone: phones.upload } });
    check('الحساب من الملف المرفوع اتعمل بصفه', uploaded && uploaded.grade === '3', uploaded ? String(uploaded.grade) : 'مفيش');
    fs.unlinkSync(csvPath);

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS test_import_boom;').catch(() => {});
    for (const phone of newPhones) {
      await prisma.user.deleteMany({ where: { phone } }).catch(() => {});
    }
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    await prisma.$disconnect();
  }
})();
