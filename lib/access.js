import { prisma } from './db';

/**
 * هل الطالب عنده وصول لكورس؟
 * - الأدمن دايمًا داخل.
 * - الاشتراك لازم يكون موجود ومش منتهي.
 */
export async function courseAccess(user, courseId) {
  if (!user) return { allowed: false, reason: 'guest' };
  if (user.role === 'admin') return { allowed: true, reason: 'admin' };

  const enrollment = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
  });

  if (!enrollment) return { allowed: false, reason: 'none' };
  if (enrollment.expiresAt && enrollment.expiresAt.getTime() < Date.now()) {
    return { allowed: false, reason: 'expired', enrollment };
  }
  return { allowed: true, reason: 'enrolled', enrollment };
}

/** كل الكورسات اللي الطالب مشترك فيها (مع بيانات الكورس). */
export async function activeEnrollments(userId) {
  const rows = await prisma.enrollment.findMany({
    where: { userId },
    include: { course: true },
    orderBy: { createdAt: 'desc' },
  });
  return rows.filter((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now());
}

/** الدروس اللي الطالب خلّصها في كورس معين. */
export async function completedLessonIds(userId, courseId) {
  const rows = await prisma.lessonProgress.findMany({
    where: { userId, courseId },
    select: { lessonId: true },
  });
  return new Set(rows.map((r) => r.lessonId));
}

/** تقدم الطالب في كورس: عدد الدروس اللي خلّصها من الإجمالي. */
export async function courseProgress(userId, courseId) {
  const [total, done] = await Promise.all([
    prisma.lesson.count({ where: { courseId } }),
    prisma.lessonProgress.count({ where: { userId, courseId } }),
  ]);
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}
