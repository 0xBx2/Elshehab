import { prisma } from '@/lib/db';
import { num } from '@/lib/format';
import { Clipboard } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function AdminExamsPage() {
  const exams = await prisma.exam.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      course: { select: { id: true, title: true } },
      _count: { select: { questions: true, attempts: true } },
    },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الامتحانات</h1>
          <p>كل امتحان تابع لكورس. الأسئلة والدرجات بتتظبط من صفحة الامتحان.</p>
        </div>
        <a className="btn btn-ghost btn-sm" href="/admin/courses">
          <Clipboard width={16} height={16} />
          إضافة من صفحة الكورس
        </a>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>الامتحان</th>
              <th>الكورس</th>
              <th>أسئلة</th>
              <th>محاولات</th>
              <th>المدة</th>
              <th>الحالة</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {exams.length ? (
              exams.map((exam) => (
                <tr key={exam.id}>
                  <td>
                    <a href={`/admin/exams/${exam.id}`} style={{ fontWeight: 600 }}>
                      {exam.title}
                    </a>
                  </td>
                  <td className="small">{exam.course.title}</td>
                  <td className="num">{exam._count.questions}</td>
                  <td className="num">{exam._count.attempts}</td>
                  <td className="num">{exam.durationMinutes} د</td>
                  <td>
                    <span className={`chip ${exam.isPublished ? 'chip-teal' : ''}`}>
                      {exam.isPublished ? 'منشور' : 'مسودّة'}
                    </span>
                  </td>
                  <td>
                    <div className="actions">
                      <a className="btn btn-quiet" href={`/admin/exams/${exam.id}`}>
                        تعديل
                      </a>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="small muted">
                  مفيش امتحانات لسه. اعمل امتحان من صفحة الكورس.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="small muted" style={{ marginTop: 14 }}>
        إجمالي {num(exams.length)} امتحان.
      </p>
    </>
  );
}
