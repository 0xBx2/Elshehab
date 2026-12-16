'use client';

import { useEffect, useState } from 'react';
import { Alert, CheckCircle } from '@/components/icons';

/**
 * رسايل النجاح والخطأ اللي بتيجي في الرابط (?ok= / ?err=)
 * بتظهر كـ toast فوق الشاشة وبتختفي لوحدها بعد ٦ ثواني.
 */
export default function Flash({ ok, err }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    if (!ok && !err) return undefined;
    const timer = setTimeout(() => setVisible(false), 6000);
    return () => clearTimeout(timer);
  }, [ok, err]);

  if ((!ok && !err) || !visible) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {ok ? (
        <div className="toast toast-ok">
          <CheckCircle width={18} height={18} />
          <span>{ok}</span>
          <button type="button" className="toast-close" onClick={() => setVisible(false)} aria-label="إغلاق">
            ×
          </button>
        </div>
      ) : null}
      {err ? (
        <div className="toast toast-err">
          <Alert width={18} height={18} />
          <span>{err}</span>
          <button type="button" className="toast-close" onClick={() => setVisible(false)} aria-label="إغلاق">
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}
