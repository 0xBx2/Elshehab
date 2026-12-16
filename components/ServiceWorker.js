'use client';

import { useEffect } from 'react';

/** بيسجّل عامل الخدمة بعد تحميل الصفحة — مش في وضع التطوير. */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    const timer = setTimeout(() => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  return null;
}
