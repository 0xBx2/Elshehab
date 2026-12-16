/**
 * مزوّد إرسال أكواد التحقق على واتساب.
 * كل حاجة من متغيّرات البيئة — مفيش أي مفتاح أو رقم متثبت في الكود،
 * والكود نفسه ومفتاح الـAPI مش بيتطبعوا في أي لوج.
 */

export function otpConfig() {
  const base = String(process.env.WHATSAPP_API_URL || 'https://waba.karzoun.chat').replace(/\/+$/, '');
  return {
    enabled: String(process.env.WHATSAPP_OTP_ENABLED || '') === '1',
    baseUrl: base,
    token: String(process.env.WHATSAPP_API_TOKEN || '').trim(),
    phoneId: String(process.env.WHATSAPP_PHONE_ID || '').trim(),
    template: String(process.env.WHATSAPP_OTP_TEMPLATE || '').trim(),
    language: String(process.env.WHATSAPP_OTP_LANG || 'ar').trim(),
  };
}

/** هل القناة جاهزة للاستخدام؟ (مفعّلة + مفتاح + قالب معتمد) */
export function isWhatsAppOtpReady() {
  const config = otpConfig();
  return Boolean(config.enabled && config.token && config.template && config.phoneId);
}

/** سبب عدم الجهوزية — بيتعرض في اللوحة للأدمن */
export function whatsAppOtpStatus() {
  const config = otpConfig();
  if (!config.enabled) return 'قناة واتساب مقفولة (WHATSAPP_OTP_ENABLED=1 لتفعيلها).';
  if (!config.token) return 'مفتاح واتساب مش متظبط (WHATSAPP_API_TOKEN).';
  if (!config.phoneId) return 'رقم واتساب المرسل مش متظبط (WHATSAPP_PHONE_ID).';
  if (!config.template) return 'قالب التحقق المعتمد مش متظبط (WHATSAPP_OTP_TEMPLATE).';
  return 'جاهزة.';
}

/**
 * إرسال كود التحقق. بيرجع { ok } أو { ok:false, error } — مفيش رمي استثناء.
 * الرسالة بتروح كـ template معتمد (زي ما واتساب بيشترط لأكواد التحقق).
 */
export async function sendOtp(phone, code) {
  const config = otpConfig();
  if (!isWhatsAppOtpReady()) return { ok: false, error: 'قناة واتساب مش جاهزة' };

  const payload = {
    messaging_product: 'whatsapp',
    to: phone,
    type: 'template',
    template: {
      name: config.template,
      language: { code: config.language },
      components: [{ type: 'body', parameters: [{ type: 'text', text: code }] }],
    },
  };

  try {
    const response = await fetch(`${config.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      // بنسجّل الحالة بس — مفيش أي تفاصيل فيها المفتاح أو الكود
      return { ok: false, error: `فشل إرسال واتساب (HTTP ${response.status})` };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'مش قادر أوصل لخدمة واتساب' };
  }
}
