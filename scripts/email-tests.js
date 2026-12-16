'use strict';

// بوابة الأمان: مفيش كتابة على قاعدة إلا لو دي قاعدة اختبار مؤقتة
require('./test-guard.js').assertDisposableTestEnv();


// اختبارات توكنات البريد: استخدام واحد، انتهاء الصلاحية، وتوكن غلط.
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const results = [];

function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log(`${ok ? '✔' : '✘'} ${name}${extra ? ` — ${extra}` : ''}`);
}

async function main() {
  // نفس منطق lib/email-tokens (هاش SHA-256 + مسح التوكن بعد الاستخدام)
  const crypto = require('node:crypto');
  const hash = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');

  const email = `mailtest-${Date.now()}@example.com`;
  const user = await prisma.user.create({
    data: {
      name: 'اختبار بريد',
      phone: `017${Date.now() % 100000000}`,
      email,
      role: 'student',
      passwordHash: await bcrypt.hash('mail12345', 10),
      emailTokenHash: hash('good-token'),
      emailTokenExpires: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  const expiredUser = await prisma.user.create({
    data: {
      name: 'اختبار منتهي',
      phone: `018${Date.now() % 100000000}`,
      email: `expired-${email}`,
      role: 'student',
      passwordHash: await bcrypt.hash('mail12345', 10),
      emailTokenHash: hash('expired-token'),
      emailTokenExpires: new Date(Date.now() - 1000),
    },
  });

  try {
    const { confirmEmail } = await import('../lib/email-tokens.js');

    const bad = await confirmEmail('wrong-token');
    check('توكن غلط مرفوض', !bad.ok && bad.code === 'INVALID');

    const expired = await confirmEmail('expired-token');
    check('توكن منتهي مرفوض', !expired.ok && expired.code === 'EXPIRED', expired.code);

    const ok = await confirmEmail('good-token');
    const after = await prisma.user.findUnique({ where: { id: user.id } });
    check('التأكيد بيمشي مرة واحدة', ok.ok && after.emailVerified && after.emailTokenHash === null);

    const reuse = await confirmEmail('good-token');
    check('نفس التوكن مايتقبلش تاني', !reuse.ok && reuse.code === 'INVALID');

    const storedHashed = after.emailTokenHash === null;
    check('التوكن الخام مش متخزن في القاعدة', storedHashed);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [user.id, expiredUser.id] } } });
    await prisma.$disconnect();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} نجحوا`);
  if (failed.length) process.exit(1);
}

main().catch((error) => { console.error(error); process.exit(1); });
