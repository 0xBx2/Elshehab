import { Alert, CheckCircle } from '@/components/icons';

/** رسايل النجاح والخطأ اللي بتيجي في الرابط (?ok= / ?err=) */
export default function Flash({ ok, err }) {
  if (!ok && !err) return null;

  return (
    <div style={{ marginBottom: 18 }}>
      {ok ? (
        <div className="alert alert-ok row">
          <CheckCircle width={18} height={18} />
          <span>{ok}</span>
        </div>
      ) : null}
      {err ? (
        <div className="alert alert-error row" style={{ marginTop: ok ? 8 : 0 }}>
          <Alert width={18} height={18} />
          <span>{err}</span>
        </div>
      ) : null}
    </div>
  );
}
