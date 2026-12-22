'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUser, hashPassword } from '@/lib/auth';
import { verifyResetToken } from '@/lib/email-tokens';
import { expiry, newToken } from '@/lib/email-tokens';
import { sendConfirmationEmail, sendResetEmail } from '@/lib/emails';
import { isMailConfigured } from '@/lib/mailer';
import { rateLimit } from '@/lib/ratelimit';

/** إعادة إرسال رابط تأكيد البريد للمستخدم الحالي. */
export async function resendConfirmation(prevState) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!user.email) return { error: 'مفيش بريد على حسابك. ضيف بريد من بياناتك أو كلّم الأستاذ.' };
  if (user.emailVerified) return { ok: 'بريدك متأكد بالفعل.' };
  if (!isMailConfigured()) return { error: 'إرسال البريد مش متظبط على السيرفر دلوقتي. كلّم الأستاذ.' };

  const limit = rateLimit(`resend-confirm:${user.id}`, 3, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'طلبت رابط كتير. استنى شوية وجرّب تاني.' };

  const token = newToken();
  // البعت الأول: لو الإرسال فشل، التوكن القديم يفضل شغال بدل ما نلغيه من غير بديل
  const sent = await sendConfirmationEmail(user, token.raw);
  if (!sent.ok) return { error: 'مش قادر أبعت الرسالة دلوقتي. جرّب تاني بعد شوية.' };

  await prisma.user.update({
    where: { id: user.id },
    data: { emailTokenHash: token.hash, emailTokenExpires: expiry(60 * 24) },
  });

  return { ok: 'بعتنالك رابط تأكيد جديد على بريدك.' };
}

/** طلب استعادة كلمة السر — الرد دايمًا واحد عشان ما نكشفش مين عنده حساب. */
export async function requestPasswordReset(prevState, formData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  if (!email) return { error: 'اكتب بريدك.' };

  const limit = rateLimit(`reset:${email}`, 3, 60 * 60 * 1000);
  const generic = { ok: 'لو البريد ده مسجل عندنا، هيوصلك رابط لتغيير كلمة السر خلال دقايق.' };

  if (!limit.ok) return { error: 'طلبت استعادة كتير. استنى ساعة وجرّب تاني.' };
  if (!isMailConfigured()) return { error: 'استعادة كلمة السر بالإيميل مش متظبطة على السيرفر. كلّم الأستاذ على واتساب.' };

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return generic;

  const token = newToken();
  await prisma.user.update({
    where: { id: user.id },
    data: { resetTokenHash: token.hash, resetExpires: expiry(60) },
  });

  await sendResetEmail(user, token.raw);
  return generic;
}

/** تعيين كلمة سر جديدة بالتوكن. */
export async function resetPassword(prevState, formData) {
  const rawToken = String(formData.get('token') || '');
  const password = String(formData.get('password') || '');
  const confirm = String(formData.get('confirm') || '');

  const limit = rateLimit(`reset-confirm:${rawToken.slice(0, 12)}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return { error: 'محاولات كتير. استنى شوية وجرّب تاني.' };

  if (password.length < 8) return { error: 'كلمة السر لازم 8 حروف على الأقل.' };
  if (password.length > 200) return { error: 'كلمة السر طويلة جدًا (الحد 200 حرف).' };
  if (password !== confirm) return { error: 'كلمة السر وتأكيدها مش متطابقين.' };

  const check = await verifyResetToken(rawToken);
  if (!check.ok) {
    return {
      error:
        check.code === 'EXPIRED'
          ? 'الرابط انتهت صلاحيته. اطلب رابط جديد من صفحة استعادة كلمة السر.'
          : 'الرابط مش صالح. اطلب رابط جديد.',
    };
  }

  // استخدام واحد: بنمسح التوكن في نفس التحديث
  // الشرط جوّه التحديث: التوكن لازم يبقى هو هو ولسه صالح والحساب شغال
  const updated = await prisma.user.updateMany({
    where: {
      id: check.user.id,
      resetTokenHash: check.user.resetTokenHash,
      resetExpires: { gt: new Date() },
      isActive: true,
    },
    data: { passwordHash: await hashPassword(password), resetTokenHash: null, resetExpires: null },
  });

  if (updated.count === 0) return { error: 'الرابط اتستخدم بالفعل. اطلب رابط جديد.' };

  // كل الجلسات القديمة بتتقفل
  await prisma.session.deleteMany({ where: { userId: check.user.id } });

  return { ok: 'تم تغيير كلمة السر. تقدر تدخل بيها دلوقتي.' };
}
