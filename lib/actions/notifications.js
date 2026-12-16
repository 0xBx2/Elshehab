'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { markAllRead } from '@/lib/notify';

export async function markNotificationsRead() {
  const user = await requireUser('/notifications');
  await markAllRead(user.id);
  revalidatePath('/notifications');
  revalidatePath('/');
  redirect('/notifications?ok=' + encodeURIComponent('كل الإشعارات اتقرأت'));
}
