/**
 * إشعارات داخل الموقع: بتتكتب للطالب بس، ومفيش أي إرسال خارجي.
 */

import { prisma } from '@/lib/db';

export const NOTIFICATION_TYPES = {
  homework: 'واجب',
  lesson: 'حصة جديدة',
  exam: 'امتحان جديد',
  subscription: 'اشتراك',
  announcement: 'إعلان',
};

/**
 * الطلاب اللي مش المفروض يوصلهم النوع ده دلوقتي:
 * اللي كتموا النوع، واللي موقفين كل الإشعارات مؤقتًا (pausedUntil لسه في المستقبل).
 */
export async function mutedUsers(type, userIds) {
  if (!userIds.length) return new Set();
  const rows = await prisma.notificationPref.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, muted: true, pausedUntil: true },
  });
  const now = Date.now();
  return new Set(
    rows
      .filter((row) => String(row.muted || '').split(',').map((part) => part.trim()).includes(type)
        || (row.pausedUntil && row.pausedUntil.getTime() > now))
      .map((row) => row.userId),
  );
}

/** إشعار لمجموعة طلاب محددة — مع احترام تفضيلات كل طالب. */
export async function notifyUsers(userIds, { type, title, body = null, href = null }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return 0;
  const muted = await mutedUsers(type, ids);
  const targets = ids.filter((userId) => !muted.has(userId));
  if (!targets.length) return 0;
  await prisma.notification.createMany({
    data: targets.map((userId) => ({ userId, type, title, body, href })),
  });
  return targets.length;
}

/** إشعار لكل الطلاب المشتركين في كورس (اشتراك ساري). */
export async function notifyCourseStudents(courseId, payload) {
  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    select: { userId: true, expiresAt: true },
  });
  const active = enrollments
    .filter((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now())
    .map((row) => row.userId);
  return notifyUsers(active, payload);
}

export async function unreadCount(userId) {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function markAllRead(userId) {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
