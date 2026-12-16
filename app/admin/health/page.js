import { requireAdmin } from '@/lib/auth';
import { systemHealth } from '@/lib/health';
import { fmtDateTime, num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'صحة النظام — لوحة الإدارة' };

function mb(bytes) {
  if (!bytes) return '0 MB';
  const value = bytes / (1024 * 1024);
  if (value >= 1024) {
    const gb = value / 1024;
    return `${gb >= 100 ? Math.round(gb) : gb.toFixed(1)} GB`;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} MB`;
}

function duration(seconds) {
  if (seconds < 60) return `${num(seconds)} ثانية`;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${num(days)} يوم و${num(hours)} ساعة`;
  if (hours) return `${num(hours)} ساعة و${num(minutes)} دقيقة`;
  return `${num(minutes)} دقيقة`;
}

export default async function HealthPage() {
  await requireAdmin();
  const health = await systemHealth();
  const newestBackup = health.backups[0];
  const backupAgeDays = newestBackup?.modifiedAt ? Math.floor((Date.now() - newestBackup.modifiedAt.getTime()) / 86400000) : null;

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>صحة النظام</h1>
          <p>حالة السيرفر وقاعدة البيانات والملفات والنسخ الاحتياطية في مكان واحد. الصفحة للقراءة بس.</p>
        </div>
        <a className="btn btn-quiet btn-sm" href="/admin/logs">سجل الأخطاء</a>
      </div>

      {backupAgeDays !== null && backupAgeDays >= 2 ? (
        <p className="form-err">آخر نسخة احتياطية بقالها {num(backupAgeDays)} يوم. راجع النسخ التلقائي.</p>
      ) : null}

      <div className="report-stats" style={{ marginBottom: 18 }}>
        <div className="report-stat"><b>{duration(health.app.uptimeSeconds)}</b><span>مدة التشغيل</span></div>
        <div className="report-stat"><b>{num(health.app.memoryMb)} MB</b><span>ذاكرة التشغيل</span></div>
        <div className="report-stat"><b>{mb(health.db.bytes)}</b><span>حجم قاعدة البيانات</span></div>
        <div className="report-stat"><b>{mb(health.uploads.bytes)}</b><span>حجم الملفات المرفوعة</span></div>
        <div className="report-stat"><b>{num(health.backups.length)}</b><span>نسخ احتياطية</span></div>
        <div className="report-stat"><b>{health.disk ? mb(health.disk.freeBytes) : '—'}</b><span>مساحة فاضية</span></div>
      </div>

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><h2>التشغيل</h2></div>
        <div className="panel-body">
          <div className="table-wrap">
            <table className="table">
              <tbody>
                <tr><td>إصدار Node</td><td className="num">{health.app.node}</td></tr>
                <tr><td>النظام</td><td className="num">{health.app.platform}</td></tr>
                <tr><td>رابط الموقع</td><td className="num">{health.app.baseUrl || '—'}</td></tr>
                <tr><td>البريد (SMTP)</td><td>{health.app.emailConfigured ? <span className="chip chip-teal">متظبط</span> : <span className="chip">مش متظبط</span>}</td></tr>
                <tr><td>واتساب OTP</td><td>{health.app.whatsappOtp ? <span className="chip chip-teal">مفتوح</span> : <span className="chip">مقفول</span>}</td></tr>
                <tr><td>آخر عملية في سجل التدقيق</td><td>{health.lastAudit ? `${health.lastAudit.action} · ${fmtDateTime(health.lastAudit.createdAt)}` : '—'}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head"><h2>قاعدة البيانات والمحتوى</h2></div>
        <div className="panel-body">
          <div className="table-wrap">
            <table className="table">
              <tbody>
                <tr><td>ملف قاعدة البيانات</td><td className="num">{health.db.exists ? mb(health.db.bytes) : 'مش موجود'}</td></tr>
                <tr><td>ملف WAL (كتابة مؤقتة)</td><td className="num">{health.db.walBytes ? mb(health.db.walBytes) : 'مفيش ملف WAL دلوقتي — ده طبيعي لما مفيش كتابة معلّقة'}</td></tr>
                <tr><td>المستخدمون</td><td className="num">{num(health.counts.users)} ({num(health.counts.students)} طالب)</td></tr>
                <tr><td>الدروس والحصص</td><td className="num">{num(health.counts.courses)} درس · {num(health.counts.lessons)} حصة</td></tr>
                <tr><td>المحاولات والتسليمات</td><td className="num">{num(health.counts.attempts)} · {num(health.counts.submissions)}</td></tr>
                <tr><td>الإشعارات</td><td className="num">{num(health.counts.notifications)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>الملفات والنسخ الاحتياطية</h2>
          <span className="mono">{num(health.uploads.files)} ملف</span>
        </div>
        <div className="panel-body">
          <p className="small muted" style={{ marginTop: 0 }}>
            أكبر ملف مرفوع: {health.uploads.largest ? `${health.uploads.largest.name} (${mb(health.uploads.largest.size)})` : '—'}
          </p>
          {health.backups.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>النسخة</th><th>الحجم</th><th>التاريخ</th></tr></thead>
                <tbody>
                  {health.backups.slice(0, 8).map((backup) => (
                    <tr key={backup.name}>
                      <td className="num small">{backup.name}</td>
                      <td className="num">{mb(backup.bytes)}</td>
                      <td className="small muted">{fmtDateTime(backup.modifiedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="small muted">مفيش نسخ احتياطية في المجلد. راجع docs/backup.md.</p>
          )}
        </div>
      </section>
    </>
  );
}
