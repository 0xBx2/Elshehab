import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { NOTIFICATION_TYPES, unreadCount } from '@/lib/notify';
import { markNotificationsRead, saveNotificationPrefs } from '@/lib/actions/notifications';

export const metadata = { title: 'الإشعارات — أكاديمية الشهاب' };

function when(date) {
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(date);
}

export default async function NotificationsPage({ searchParams }) {
  const user = await requireUser('/notifications');
  const params = await searchParams;

  const [items, unread, pref] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 60 }),
    unreadCount(user.id),
    prisma.notificationPref.findUnique({ where: { userId: user.id }, select: { muted: true } }),
  ]);
  const muted = new Set(String(pref?.muted || '').split(',').map((part) => part.trim()).filter(Boolean));

  return (
    <div className="wrap section-tight" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <div className="admin-head" style={{ marginBottom: 14 }}>
        <div>
          <h1>الإشعارات</h1>
          <p>كل جديد في حصصك: واجبات، امتحانات، وحصص جديدة. مفيش رسائل بتتبعت برة الموقع.</p>
        </div>
        {unread ? (
          <form action={markNotificationsRead}>
            <button className="btn btn-ghost btn-sm" type="submit">اقرأ الكل ({unread})</button>
          </form>
        ) : null}
      </div>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}

      <details className="notif-prefs">
        <summary>تفضيلات الإشعارات</summary>
        <form action={saveNotificationPrefs} className="notif-prefs-body">
          <p className="small muted">علّم على أي نوع مش عايز يوصلك — الباقي هيوصلك عادي.</p>
          {Object.entries(NOTIFICATION_TYPES).map(([type, label]) => (
            <label className="check" key={type}>
              <input type="checkbox" name="muted" value={type} defaultChecked={muted.has(type)} />
              <span>{label}</span>
            </label>
          ))}
          <button className="btn btn-sm" type="submit">حفظ التفضيلات</button>
        </form>
      </details>

      {!items.length ? (
        <div className="empty-state">
          <b>مفيش إشعارات لسه</b>
          <p>لما ينزل واجب أو امتحان أو حصة في كورس مشترك فيه، هيظهر هنا.</p>
        </div>
      ) : null}

      <div className="notif-list">
        {items.map((item) => (
          <article className={`notif${item.readAt ? '' : ' is-new'}`} key={item.id}>
            <div className="notif-head">
              <span className="chip">{NOTIFICATION_TYPES[item.type] || item.type}</span>
              <span className="muted small">{when(item.createdAt)}</span>
            </div>
            <b>{item.title}</b>
            {item.body ? <p>{item.body}</p> : null}
            {item.href ? <a className="link-arrow" href={item.href}>افتح</a> : null}
          </article>
        ))}
      </div>
    </div>
  );
}
