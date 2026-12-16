import { baseUrl, isMailConfigured, sendMail } from './mailer';

/** رسالة تأكيد البريد. */
export async function sendConfirmationEmail(user, rawToken) {
  if (!user.email) return { ok: false, error: 'مفيش بريد على الحساب' };
  if (!isMailConfigured()) return { ok: false, error: 'SMTP مش متظبط' };

  const link = `${baseUrl()}/confirm-email?token=${rawToken}`;

  return sendMail({
    to: user.email,
    subject: 'تأكيد بريدك — أكاديمية الشهاب',
    text: `أهلاً ${user.name}،\n\nلتأكيد بريدك افتح الرابط ده (صالح 24 ساعة):\n${link}\n\nلو مش إنت اللي سجلت، تجاهل الرسالة.`,
    html: `<div dir="rtl" style="font-family:sans-serif"><p>أهلاً ${user.name}،</p><p>لتأكيد بريدك افتح الرابط:</p><p><a href="${link}">${link}</a></p><p>الرابط صالح 24 ساعة.</p></div>`,
  });
}

/** رسالة استعادة كلمة السر. */
export async function sendResetEmail(user, rawToken) {
  if (!user.email) return { ok: false, error: 'مفيش بريد على الحساب' };
  if (!isMailConfigured()) return { ok: false, error: 'SMTP مش متظبط' };

  const link = `${baseUrl()}/reset-password?token=${rawToken}`;

  return sendMail({
    to: user.email,
    subject: 'استعادة كلمة السر — أكاديمية الشهاب',
    text: `أهلاً ${user.name}،\n\nلتغيير كلمة السر افتح الرابط ده (صالح ساعة):\n${link}\n\nلو مش إنت اللي طلبت، تجاهل الرسالة وكلمة السر هتفضل زي ما هي.`,
    html: `<div dir="rtl" style="font-family:sans-serif"><p>أهلاً ${user.name}،</p><p>لتغيير كلمة السر افتح الرابط:</p><p><a href="${link}">${link}</a></p><p>الرابط صالح ساعة واحدة.</p></div>`,
  });
}
