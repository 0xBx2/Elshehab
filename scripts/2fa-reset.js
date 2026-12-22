'use strict';

/**
 * إيقاف التحقق بخطوتين لحساب أدمن من على السيرفر — الطريق الأخير
 * لو الموبايل ضاع وأكواد الاسترداد كمان.
 *
 *   node scripts/2fa-reset.js 01000000001
 *
 * بيشتغل على قاعدة البيانات اللي في DATABASE_URL. لازم حد عنده وصول للسيرفر،
 * وكل استخدام بيتسجل في سجل التدقيق.
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

(async () => {
  const phone = String(process.argv[2] || '').replace(/\D/g, '');
  if (!phone) {
    console.error('اكتب رقم الأدمن: node scripts/2fa-reset.js 01xxxxxxxxx');
    process.exit(1);
  }

  const user = await prisma.user.findFirst({ where: { phone }, select: { id: true, name: true, role: true, totpEnabledAt: true } });
  if (!user) {
    console.error('مفيش حساب بالرقم ده.');
    process.exit(1);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      totpSecret: null,
      totpEnabledAt: null,
      totpPendingSecret: null,
      totpPendingAt: null,
      totpLastStep: null,
      totpRecovery: null,
      totpFailCount: null,
      totpLockedUntil: null,
    },
  });
  await prisma.twoFactorTicket.deleteMany({ where: { userId: user.id } });
  await prisma.auditLog.create({
    data: {
      actorId: null,
      actorName: 'سطر أوامر السيرفر',
      action: '2fa.reset_cli',
      targetType: 'user',
      targetId: user.id,
      meta: `إيقاف التحقق بخطوتين لـ ${user.name} من السيرفر`,
    },
  });

  console.log(`اتوقف التحقق بخطوتين لحساب ${user.name} (${user.role}). ادخل بكلمة السر وأعد التفعيل.`);
  await prisma.$disconnect();
})();
