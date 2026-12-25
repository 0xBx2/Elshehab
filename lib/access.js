import { prisma } from './db';
import { scopeGrade } from './grade-scope';

/**
 * هل الطالب عنده وصول لدرس؟
 * - الأدمن دايمًا داخل.
 * - الاشتراك لازم يكون موجود ومش منتهي.
 */
export async function courseAccess(user, courseId) {
  if (!user) return { allowed: false, reason: 'guest' };
  if (user.role === 'admin') return { allowed: true, reason: 'admin' };

  // نطاق الصف: الطالب مابياخدش وصول لكورس من صف تاني، حتى لو مشترك فيه
  const scope = scopeGrade(user);
  if (scope) {
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { grade: true } });
    if (course && course.grade && course.grade !== scope) return { allowed: false, reason: 'grade' };
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
  });

  if (!enrollment) return { allowed: false, reason: 'none' };
  if (enrollment.expiresAt && enrollment.expiresAt.getTime() < Date.now()) {
    return { allowed: false, reason: 'expired', enrollment };
  }
  return { allowed: true, reason: 'enrolled', enrollment };
}

/** كل الدروس اللي الطالب مشترك فيها (مع بيانات الدرس). */
export async function activeEnrollments(userId) {
  const rows = await prisma.enrollment.findMany({
    where: { userId },
    include: { course: true },
    orderBy: { createdAt: 'desc' },
  });
  return rows.filter((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now());
}

/** الحصص اللي الطالب خلّصها في درس معين. */
export async function completedLessonIds(userId, courseId) {
  const rows = await prisma.lessonProgress.findMany({
    where: { userId, courseId },
    select: { lessonId: true },
  });
  return new Set(rows.map((r) => r.lessonId));
}

/** تقدم الطالب في درس: عدد الحصص اللي خلّصها من الإجمالي. */
export async function courseProgress(userId, courseId) {
  const [total, done] = await Promise.all([
    prisma.lesson.count({ where: { courseId } }),
    prisma.lessonProgress.count({ where: { userId, courseId } }),
  ]);
  // ممكن done يبقى أكبر من total لو حصة اتشالت بعد ما الطالب خلّصها
  return { total, done, percent: total ? Math.min(100, Math.round((done / total) * 100)) : 0 };
}

/** هل الطالب اشترى الحصة لوحده من رصيده؟ */
export async function hasLessonPurchase(userId, lessonId) {
  if (!userId) return false;
  const row = await prisma.lessonPurchase.findUnique({
    where: { userId_lessonId: { userId, lessonId } },
    select: { id: true },
  });
  return Boolean(row);
}

/**
 * وصول لحصة واحدة — المصدر الوحيد للحقيقة: اشتراك الكورس، أو حصة مجانية،
 * أو حصة مشتراة لوحدها (من الرصيد أو بكود حصة/كوتة).
 * بتقبل الحصة ككائن أو كمعرّف.
 */
export async function lessonAccess(user, lesson) {
  const row =
    lesson && typeof lesson === 'object' && lesson.courseId
      ? lesson
      : await prisma.lesson.findUnique({
          where: { id: String(lesson?.id || lesson || '') },
          select: { id: true, courseId: true, isFree: true, course: { select: { isPublished: true, grade: true } } },
        });
  if (!row) return { allowed: false, reason: 'missing' };

  // نطاق الصف بيتفرض قبل أي حاجة تانية: حصة مجانية من صف تاني برضه مقفولة
  const scope = scopeGrade(user);
  if (scope) {
    const courseGrade = row.course && 'grade' in row.course
      ? row.course.grade
      : (await prisma.course.findUnique({ where: { id: row.courseId }, select: { grade: true } }))?.grade;
    if (courseGrade && courseGrade !== scope) return { allowed: false, reason: 'grade' };
  }

  if (row.isFree) return { allowed: true, reason: 'free' };
  if (!user) return { allowed: false, reason: 'guest' };
  if (user.role === 'admin') return { allowed: true, reason: 'admin' };
  if (user.isActive === false) return { allowed: false, reason: 'inactive' };
  // حساب مش متأكد بريده مابيفتحش محتوى
  if (user.emailVerified === false && user.verifyMethod !== 'admin') return { allowed: false, reason: 'unverified' };
  // حصة في كورس مش منشور مابتعرضش للطلاب
  if (row.course && row.course.isPublished === false) return { allowed: false, reason: 'unpublished' };

  const course = await courseAccess(user, row.courseId);
  if (course.allowed) return { allowed: true, reason: course.reason };

  if (await hasLessonPurchase(user.id, row.id)) return { allowed: true, reason: 'purchase' };
  return { allowed: false, reason: course.reason === 'expired' ? 'expired' : 'locked' };
}
