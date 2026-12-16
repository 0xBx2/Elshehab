'use strict';

/**
 * حساب طالب للاختبارات: كل اختبار بيعمل حسابه بنفسه وبيشيله في الآخر،
 * فقاعدة البيانات مابتتلوّثش بحسابات وهمية.
 */

const PASSWORD = 'test12345';

let counter = 0;

/** رقم موبايل مصري صالح وشبه فريد. */
function nextPhone() {
  counter += 1;
  const tail = String(Date.now()).slice(-6) + String(counter).padStart(2, '0');
  return `011${tail}`.slice(0, 11);
}

async function createTestStudent(prisma, { grade = '2', enrollIn = null, expiresAt = null } = {}) {
  const phone = nextPhone();
  const student = await prisma.user.create({
    data: {
      name: `طالب اختبار ${phone.slice(-4)}`,
      phone,
      passwordHash: require('bcryptjs').hashSync(PASSWORD, 4),
      role: 'student',
      grade,
      phoneVerified: true,
      emailVerified: true,
      isActive: true,
    },
  });

  if (enrollIn) {
    await prisma.enrollment.create({
      data: { userId: student.id, courseId: enrollIn, source: 'admin', expiresAt: expiresAt || new Date(Date.now() + 30 * 864e5) },
    });
  }

  return { id: student.id, name: student.name, phone, password: PASSWORD };
}

/** حذف الطالب وكل اللي بيتفرّع عنه. */
async function removeTestStudent(prisma, studentId) {
  await prisma.walletEntry.deleteMany({ where: { userId: studentId } });
  await prisma.notification.deleteMany({ where: { userId: studentId } });
  await prisma.notificationPref.deleteMany({ where: { userId: studentId } });
  await prisma.lessonPurchase.deleteMany({ where: { userId: studentId } });
  await prisma.submission.deleteMany({ where: { userId: studentId } });
  await prisma.attempt.deleteMany({ where: { userId: studentId } });
  await prisma.lessonProgress.deleteMany({ where: { userId: studentId } });
  await prisma.lessonView.deleteMany({ where: { userId: studentId } });
  await prisma.redemption.deleteMany({ where: { userId: studentId } });
  await prisma.enrollment.deleteMany({ where: { userId: studentId } });
  await prisma.session.deleteMany({ where: { userId: studentId } });
  await prisma.parentLink.deleteMany({ where: { OR: [{ studentId }, { parentId: studentId }] } });
  await prisma.topupRequest.deleteMany({ where: { userId: studentId } });
  const gone = await prisma.user.deleteMany({ where: { id: studentId } });
  return gone.count;
}

module.exports = { createTestStudent, removeTestStudent, PASSWORD };
