import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDate } from '@/lib/format';
import { toggleBookmark } from '@/lib/actions/student-notes';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'المفضلة وملاحظاتي — أكاديمية الشهاب' };

export default async function FavoritesPage({ searchParams }) {
  const user = await requireUser('/favorites');
  const params = await searchParams;

  const [bookmarks, notes] = await Promise.all([
    prisma.lessonBookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { lesson: { select: { id: true, title: true, courseId: true, course: { select: { title: true } } } } },
    }),
    prisma.lessonNote.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      include: { lesson: { select: { id: true, title: true, courseId: true, course: { select: { title: true } } } } },
    }),
  ]);

  return (
    <div className="wrap section-tight" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <div className="admin-head" style={{ marginBottom: 14 }}>
        <div>
          <h1>المفضلة وملاحظاتي</h1>
          <p>الحصص اللي حفظتها للرجوع السريع، وكل ملاحظة كتبتها على حصة.</p>
        </div>
      </div>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head"><h2>المفضلة</h2><span className="small muted">{bookmarks.length}</span></div>
        <div className="panel-body">
          {bookmarks.length ? (
            <div className="stack-8">
              {bookmarks.map((row) => (
                <div className="row" key={row.id} style={{ gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <span>
                    <a href={`/courses/${row.lesson.courseId}/lessons/${row.lesson.id}`}>{row.lesson.title}</a>
                    <span className="small muted"> · {row.lesson.course.title}</span>
                  </span>
                  <form action={toggleBookmark}>
                    <input type="hidden" name="lessonId" value={row.lesson.id} />
                    <input type="hidden" name="back" value="/favorites" />
                    <button className="btn btn-quiet btn-sm" type="submit">شيلها</button>
                  </form>
                </div>
              ))}
            </div>
          ) : <p className="small muted">مفيش حصص في المفضلة لسه — من صفحة أي حصة اضغط «ضيفها للمفضلة».</p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>ملاحظاتي</h2><span className="small muted">{notes.length}</span></div>
        <div className="panel-body">
          {notes.length ? (
            <div className="stack-12">
              {notes.map((row) => (
                <article className="note-card" key={row.id}>
                  <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <a href={`/courses/${row.lesson.courseId}/lessons/${row.lesson.id}`}><b>{row.lesson.title}</b></a>
                    <span className="small muted">{fmtDate(row.updatedAt)}</span>
                  </div>
                  <p className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{row.body}</p>
                </article>
              ))}
            </div>
          ) : <p className="small muted">مفيش ملاحظات لسه — اكتب أول واحدة من صفحة الحصة.</p>}
        </div>
      </section>
    </div>
  );
}
