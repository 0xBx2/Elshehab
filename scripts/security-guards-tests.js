'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * حراس الصفحات: صفحة إدارية من غير جلسة لازم تحوّل للدخول، مش ترمي خطأ.
 * ده كان عيب وصل للإنتاج: /admin/security كانت بتقرا me.id من غير فحص.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

async function sessionCookie(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.session.create({
    data: { token: crypto.createHash('sha256').update(token).digest('hex'), userId, expiresAt: new Date(Date.now() + 3600 * 1000) },
  });
  return `elshehab_session=${token}`;
}

const visit = (path, cookie) =>
  fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: 'manual' });

/**
 * فحص ساكن: أي صفحة بتاخد getCurrentUser() وبعدين بتقرا منها حقل من غير فحص
 * (أو حارس) بترمي في الإنتاج. الفحص ده هو اللي كان هيمسك عيب /admin/security.
 */
function unguardedPages() {
  const root = path.join(__dirname, '..', 'app');
  const hits = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'page.js') {
        const source = fs.readFileSync(full, 'utf8');
        const match = /const (\w+) = await getCurrentUser\(\);/.exec(source);
        if (!match) continue;
        const name = match[1];
        const rest = source.slice(match.index + match[0].length);
        const guarded =
          new RegExp(`if \\(!${name}\\)`).test(rest) ||
          new RegExp(`\\b${name}\\?\\.`).test(rest) ||
          new RegExp(`\\b${name} &&`).test(rest) ||
          new RegExp(`if \\(${name}\\)`).test(rest) ||
          // استخدام داخل شرط ثلاثي (user ? ... : ...) حارس برضه
          new RegExp(`\\b${name} \\?`).test(rest);
        const deref = new RegExp(`\\b${name}\\.(id|name|role|grade|phone|email)`).test(rest);
        if (deref && !guarded) hits.push(path.relative(path.join(__dirname, '..'), full));
      }
    }
  };
  walk(root);
  return hits;
}

(async () => {
  const STAMP = String(Date.now()).slice(-6);
  let admin = null;
  let student = null;
  let ticket = null;

  try {
    const unguarded = unguardedPages();
    check('مفيش صفحة بتقرا من مستخدم من غير فحص', unguarded.length === 0, unguarded.join(', '));

    admin = await prisma.user.create({
      data: {
        name: `أدمن حارس ${STAMP}`,
        phone: `0155${STAMP}0`.slice(0, 11),
        role: 'admin',
        passwordHash: bcrypt.hashSync(`pass-${STAMP}`, 4),
        emailVerified: true,
        isActive: true,
        mustChangePassword: false,
      },
    });
    student = await prisma.user.create({
      data: {
        name: `طالب حارس ${STAMP}`,
        phone: `0156${STAMP}0`.slice(0, 11),
        role: 'student',
        grade: '3',
        passwordHash: bcrypt.hashSync(`pass-${STAMP}`, 4),
        emailVerified: true,
        isActive: true,
      },
    });

    // 1) من غير أي جلسة
    for (const path of ['/admin', '/admin/security', '/admin/students', '/admin/wallet', '/admin/admins']) {
      const res = await visit(path);
      const location = res.headers.get('location') || '';
      check(`${path} من غير جلسة بيحوّل مش بيرمي`, res.status >= 300 && res.status < 400, `${res.status} ${location}`);
      check(`${path} بيحوّل لصفحة الدخول`, location.includes('/login'), location);
    }

    const receipt = await visit('/wallet/receipt/whatever');
    check('/wallet/receipt من غير جلسة بيحوّل', receipt.status >= 300 && receipt.status < 400, String(receipt.status));

    // 2) نص الطريق: تذكرة 2FA من غير جلسة
    const token = crypto.randomBytes(32).toString('hex');
    ticket = await prisma.twoFactorTicket.create({
      data: { tokenHash: crypto.createHash('sha256').update(token).digest('hex'), userId: admin.id, expiresAt: new Date(Date.now() + 600000) },
    });
    const pendingCookie = `elshehab_2fa=${token}`;
    for (const path of ['/admin', '/admin/security']) {
      const res = await visit(path, pendingCookie);
      const location = res.headers.get('location') || '';
      check(`${path} في نص التحقق بيحوّل لصفحة الكود`, res.status >= 300 && res.status < 400 && location.includes('/login/2fa'), `${res.status} ${location}`);
    }

    // 3) طالب بجلسة سليمة: مفيش لوحة تحكم
    const studentCookie = await sessionCookie(student.id);
    const studentAdmin = await visit('/admin/security', studentCookie);
    check('الطالب مايفتحش صفحة الأمان', studentAdmin.status >= 300 && studentAdmin.status < 400 && (studentAdmin.headers.get('location') || '').includes('/dashboard'), String(studentAdmin.status));

    // 4) أدمن بجلسة سليمة: الصفحة تفتح
    const adminCookie = await sessionCookie(admin.id);
    const ok = await visit('/admin/security', adminCookie);
    const body = ok.status === 200 ? await ok.text() : '';
    check('الأدمن بيفتح صفحة الأمان', ok.status === 200, String(ok.status));
    check('الصفحة فيها عنوانها', body.includes('أمان الحساب'));
  } finally {
    if (ticket) await prisma.twoFactorTicket.deleteMany({ where: { userId: admin?.id } });
    for (const user of [admin, student]) {
      if (!user) continue;
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\n${pass} نجح · ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
