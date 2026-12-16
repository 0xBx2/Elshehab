'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { audit } from '@/lib/audit';

const MIN_LENGTH = 8;

/**
 * تغيير الباسورد المؤقت للأدمن (أول دخول).
 * الباسورد الحالي مطلوب كإثبات، والباسورد المؤقت مابيبقاش شغال بعد التغيير،
 * وكل الجلسات التانية بتتلغي.
 */
export async function changeInitialPassword(formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' || !user.mustChangePassword) redirect('/admin');

  const current = String(formData.get('current') || '');
  const next = String(formData.get('password') || '');
  const confirm = String(formData.get('confirm') || '');

  const fail = (message) => redirect(`/account/change-password?first=1&err=${encodeURIComponent(message)}`);

  if (!(await verifyPassword(current, user.passwordHash))) fail('كلمة السر الحالية مش صح.');
  if (next.length < MIN_LENGTH) fail(`كلمة السر الجديدة لازم تكون ${MIN_LENGTH} حروف أو أكتر.`);
  if (next !== confirm) fail('كلمة السر الجديدة وتأكيدها مش متطابقين.');
  if (await verifyPassword(next, user.passwordHash)) fail('اختار كلمة سر مختلفة عن المؤقتة.');

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false },
  });

  await audit({
    actor: user,
    action: 'auth.initial_password_changed',
    targetType: 'user',
    targetId: user.id,
    meta: 'الأدمن غيّر الباسورد المؤقت في أول دخول',
  });

  redirect('/admin?ok=' + encodeURIComponent('كلمة السر اتغيرت. الباسورد المؤقت مابقاش شغال.'));
}
