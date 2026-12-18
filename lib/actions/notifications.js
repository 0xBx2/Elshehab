'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { NOTIFICATION_TYPES, markAllRead } from '@/lib/notify';

export async function markNotificationsRead() {
  const user = await requireUser('/notifications');
  await markAllRead(user.id);
  revalidatePath('/notifications');
  revalidatePath('/');
  redirect('/notifications?ok=' + encodeURIComponent('كل الإشعارات اتقرأت'));
}

/**
 * حفظ تفضيلات الإشعارات: الأنواع المعلّمة = مكتومة،
 * والإيقاف المؤقت بيتمدد من دلوقتي لعدد أيام (0 = إلغاء الإيقاف).
 */
export async function saveNotificationPrefs(formData) {
  const user = await requireUser('/notifications');
  const allowed = new Set(Object.keys(NOTIFICATION_TYPES));
  const muted = [...new Set(formData.getAll('muted').map((value) => String(value)).filter((value) => allowed.has(value)))];

  const pauseDays = Math.max(0, Math.min(30, Number(formData.get('pauseDays') || 0) || 0));
  const pausedUntil = pauseDays ? new Date(Date.now() + pauseDays * 24 * 60 * 60 * 1000) : null;

  await prisma.notificationPref.upsert({
    where: { userId: user.id },
    create: { userId: user.id, muted: muted.join(','), pausedUntil },
    update: { muted: muted.join(','), pausedUntil },
  });

  revalidatePath('/notifications');
  const message = pauseDays ? `اتحفظت. الإشعارات موقوفة ${pauseDays} يوم.` : 'تفضيلات الإشعارات اتحفظت.';
  redirect('/notifications?ok=' + encodeURIComponent(message));
}
