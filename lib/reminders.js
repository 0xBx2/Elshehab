/**
 * تذكير بانتهاء الاشتراك.
 * مفيش cron على السيرفر، فالتذكير بيتعمل وقت ما الطالب يفتح لوحته: بنشوف
 * الاشتراكات اللي باقي لها 3 أيام أو أقل، وبنكتب إشعار واحد لكل اشتراك لكل تاريخ انتهاء
 * (المفتاح المكرر بيمنع التكرار حتى لو الطالب فتح الصفحة كل شوية).
 */

import { prisma } from '@/lib/db';
import { fmtDate } from '@/lib/format';
import { mutedUsers } from '@/lib/notify';

const WARN_DAYS = 3;

export async function ensureExpiryReminders(userId) {
  const now = new Date();
  const until = new Date(now.getTime() + WARN_DAYS * 24 * 60 * 60 * 1000);

  const enrollments = await prisma.enrollment.findMany({
    where: { userId, expiresAt: { gt: now, lte: until } },
    select: { id: true, expiresAt: true, course: { select: { title: true } } },
  });
  if (!enrollments.length) return 0;

  // لو الطالب كاتم إشعارات الاشتراك، مفيش تذكير
  const muted = await mutedUsers('subscription', [userId]);
  if (muted.has(userId)) return 0;

  let created = 0;
  for (const row of enrollments) {
    const day = row.expiresAt.toISOString().slice(0, 10);
    const days = Math.max(1, Math.ceil((row.expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
    try {
      await prisma.notification.create({
        data: {
          userId,
          type: 'subscription',
          title: `اشتراكك في «${row.course.title}» قرب يخلص`,
          body: `باقي ${days === 1 ? 'يوم واحد' : days === 2 ? 'يومين' : `${days} أيام`} وينتهي في ${fmtDate(row.expiresAt)}.`,
          href: '/courses',
          dedupeKey: `expiry:${row.id}:${day}`,
        },
      });
      created += 1;
    } catch (error) {
      // المفتاح المكرر موجود يعني الإشعار اتبعت خلاص — ده مش خطأ
      if (!String(error?.code || '').includes('P2002')) throw error;
    }
  }
  return created;
}
