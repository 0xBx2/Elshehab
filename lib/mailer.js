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
    // مفيش انتظار بلا نهاية: لو مزوّد البريد معلّق، الطلب مايتعلّقش
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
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
      // اسم المرسل بيتنضّف من أي علامات اقتباس/أسطر عشان ما يكسرش ترويسة from
      from: `"${String(config.fromName).replace(/[\r\n"<>]/g, ' ').trim() || 'Elshehab'}" <${config.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    return { ok: true };
  } catch (error) {
    // التفاصيل في اللوج بس: رسالة المزوّد ممكن تحتوي على بيانات الاتصال
    logError({ scope: 'mail.send', message: error.message, detail: error.stack });
    return { ok: false, error: 'فشل إرسال البريد. جرّب تاني بعد شوية.' };
  }
}

export function baseUrl() {
  const configured = String(process.env.BASE_URL || '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  // مفيش BASE_URL: في الإنتاج ده خطأ إعداد، وفي التطوير بنستخدم localhost صريحًا
  if (process.env.NODE_ENV === 'production') {
    logError({ scope: 'mail.baseUrl', message: 'BASE_URL مش متظبط في الإنتاج — لينكات البريد هتكون غلط' });
    return '';
  }
  return 'http://localhost:3000';
}
