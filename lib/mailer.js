import nodemailer from 'nodemailer';

/**
 * البريد عبر SMTP من متغيّرات البيئة — مفيش أي مزوّد متثبت في الكود.
 * لو الإعدادات ناقصة، المنصة بتشتغل عادي والبريد بيتعطّل بهدوء.
 */
export function mailConfig() {
  return {
    host: String(process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || '') === 'true',
    user: String(process.env.SMTP_USER || '').trim(),
    pass: String(process.env.SMTP_PASS || ''),
    fromName: String(process.env.MAIL_FROM_NAME || 'أكاديمية الشهاب').trim(),
    fromEmail: String(process.env.MAIL_FROM || process.env.SMTP_USER || '').trim(),
  };
}

export function isMailConfigured() {
  const config = mailConfig();
  return Boolean(config.host && config.port && config.fromEmail);
}

let transport = null;

function getTransport() {
  if (transport) return transport;
  const config = mailConfig();
  transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
  });
  return transport;
}

/**
 * إرسال رسالة. بيرجع { ok } أو { ok: false, error } — مفيش رمي استثناء
 * عشان فشل البريد ما يوقفش تسجيل حساب.
 */
export async function sendMail({ to, subject, text, html }) {
  if (!isMailConfigured()) {
    return { ok: false, error: 'البريد مش متظبط على السيرفر (SMTP)' };
  }

  const config = mailConfig();

  try {
    await getTransport().sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export function baseUrl() {
  return (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}
