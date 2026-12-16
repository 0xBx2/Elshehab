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

/** حفظ تفضيلات الإشعارات: الأنواع المعلّمة = مكتومة. */
export async function saveNotificationPrefs(formData) {
  const user = await requireUser('/notifications');
  const allowed = new Set(Object.keys(NOTIFICATION_TYPES));
  const muted = [...new Set(formData.getAll('muted').map((value) => String(value)).filter((value) => allowed.has(value)))];

  await prisma.notificationPref.upsert({
    where: { userId: user.id },
    create: { userId: user.id, muted: muted.join(',') },
    update: { muted: muted.join(',') },
  });

  revalidatePath('/notifications');
  redirect('/notifications?ok=' + encodeURIComponent('تفضيلات الإشعارات اتحفظت'));
}
