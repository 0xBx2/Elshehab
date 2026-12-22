// حد بسيط لمحاولات الدخول والتسجيل — في الذاكرة، وبيرجع لوحده بعد المدة.
export const buckets = new Map();
const MAX_KEYS = Number(process.env.RATE_LIMIT_MAX_KEYS || 20000);

/**
 * @param {string} key   مفتاح التحديد (مثلاً ip:1.2.3.4 أو login:0100...)
 * @param {number} limit أقصى عدد محاولات
 * @param {number} windowMs مدة النافذة بالملي ثانية
 * @returns {{ok: boolean, retryAfter: number}}
 */
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now > entry.resetAt) {
    // سقف لعدد المفاتيح: مفاتيح عشوائية كتير مش هتخلّي الذاكرة تكبر بلا نهاية
    if (buckets.size >= MAX_KEYS) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }

  entry.count += 1;
  if (entry.count > limit) {
    return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfter: 0 };
}

/** بعد دخول ناجح: نصفّر عدّاد الحساب. */
export function resetLimit(key) {
  buckets.delete(key);
}

// تنظيف دوري بسيط عشان الخريطة ما تكبرش
if (typeof setInterval === 'function') {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets) {
      if (now > entry.resetAt) buckets.delete(key);
    }
  }, 10 * 60 * 1000);
  if (timer.unref) timer.unref();
}
