'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { audit } from '@/lib/audit';

/** اختيار الصف للطالب — بيستخدم في التسجيل الجديد وفي الخطوة الإجبارية للحسابات القديمة. */
export async function chooseYearAction(prevState, formData) {
  // مش بنستخدم requireUser هنا: هي بتعيد التوجيه لصفحة اختيار الصف نفسها
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=%2Fchoose-year');
  if (user.role !== 'student') redirect('/dashboard');

  const grade = String(formData.get('grade') || '').trim();
  if (!['1', '2', '3'].includes(grade)) {
    return { error: 'اختار صفك الدراسي الأول.', values: { grade } };
  }

  await prisma.user.update({ where: { id: user.id }, data: { grade } });
  await audit({
    actor: user,
    action: 'student.grade_set',
    targetType: 'user',
    targetId: user.id,
    meta: `الصف اتحدد: ${grade} (من صفحة اختيار الصف)`,
  });

  revalidatePath('/dashboard');
  revalidatePath('/courses');
  redirect('/dashboard');
}
