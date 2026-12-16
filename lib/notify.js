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

/** إشعار لمجموعة طلاب محددة. */
export async function notifyUsers(userIds, { type, title, body = null, href = null }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return 0;
  await prisma.notification.createMany({
    data: ids.map((userId) => ({ userId, type, title, body, href })),
  });
  return ids.length;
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
