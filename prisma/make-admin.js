'use strict';

/**
 * ترقية حساب لأدمن (أو إنشاء حساب أدمن لو الرقم مش موجود).
 *   node prisma/make-admin.js 01012345678
 */

const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');

require('dotenv').config();

const prisma = new PrismaClient();

function normalizePhone(value) {
  let d = String(value || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) d = `0${d.slice(2)}`;
  return d;
}

async function main() {
  const phone = normalizePhone(process.argv[2]);
  if (!phone) {
    console.error('اكتب رقم الموبايل: node prisma/make-admin.js 01012345678');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { phone } });

  if (user) {
    await prisma.user.update({ where: { id: user.id }, data: { role: 'admin', isActive: true } });
    console.log(`✔ ${user.name} (${user.phone}) بقى أدمن.`);
    return;
  }

  const password = crypto.randomBytes(6).toString('base64url');
  const created = await prisma.user.create({
    data: {
      name: 'أدمن',
      phone,
      role: 'admin',
      passwordHash: await bcrypt.hash(password, 10),
    },
  });
  console.log(`✔ حساب أدمن جديد: ${created.phone}`);
  console.log(`  كلمة السر: ${password} (بتظهر مرة واحدة)`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
