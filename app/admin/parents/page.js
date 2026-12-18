import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDate, fmtDateTime, fmtPhone, gradeLabel, num } from '@/lib/format';
import { parentRegenerateCode, parentUnlink } from '@/lib/actions/admin-parents';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'أولياء الأمور — لوحة الإدارة' };

export default async function AdminParentsPage({ searchParams }) {
  await requireAdmin();
  const params = await searchParams;
  const term = String(params?.q || '').trim();

  const parents = await prisma.user.findMany({
    where: {
      role: 'parent',
      ...(term ? { OR: [{ name: { contains: term } }, { phone: { contains: term } }] } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      parentLinks: {
        include: {
          student: { select: { id: true, name: true, phone: true, grade: true, lastLoginAt: true, isActive: true } },
        },
      },
    },
  });

  // طلاب عندهم كود ولي أمر ولسه محدش ربطهم — بيبانوا عشان الأستاذ يتابع
  const unlinked = await prisma.user.findMany({
    where: { role: 'student', parentCode: { not: null }, childLinks: { none: {} } },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, name: true, phone: true, grade: true, createdAt: true },
  });

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>أولياء الأمور</h1>
          <p>
            {num(parents.length)} حساب ولي أمر · {num(parents.reduce((sum, parent) => sum + parent.parentLinks.length, 0))} ربط بطالب.
            الربط بيتم بكود بيشاركه الطالب مع ولي أمره.
          </p>
        </div>
      </div>

      {params?.ok ? <p className="form-ok">{params.ok}</p> : null}
      {params?.err ? <p className="form-err">{params.err}</p> : null}

      <form className="row" action="/admin/parents" style={{ marginBottom: 14 }}>
        <input className="input" name="q" defaultValue={term} placeholder="دوّر بالاسم أو الموبايل" style={{ maxWidth: 320 }} />
        <button className="btn btn-quiet btn-sm" type="submit">بحث</button>
      </form>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-head"><h2>حسابات أولياء الأمور</h2></div>
        <div className="panel-body">
          {parents.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>ولي الأمر</th><th>الموبايل</th><th>الطلاب المرتبطين</th><th>اتسجل</th></tr></thead>
                <tbody>
                  {parents.map((parent) => (
                    <tr key={parent.id}>
                      <td>{parent.name}</td>
                      <td className="num" dir="ltr">{fmtPhone(parent.phone)}</td>
                      <td>
                        {parent.parentLinks.length ? (
                          <div className="stack-8">
                            {parent.parentLinks.map((link) => (
                              <div className="row" key={link.id} style={{ gap: 8, flexWrap: 'wrap' }}>
                                <a href={`/admin/students/${link.student.id}`}>{link.student.name}</a>
                                <span className="small muted">
                                  {gradeLabel(link.student.grade)} · {link.student.isActive ? 'نشط' : 'موقوف'}
                                  {link.student.lastLoginAt ? ` · آخر دخول ${fmtDate(link.student.lastLoginAt)}` : ' · مادخلش لسه'}
                                </span>
                                <form action={parentUnlink}>
                                  <input type="hidden" name="id" value={link.id} />
                                  <button className="btn btn-quiet btn-sm" type="submit">فك الربط</button>
                                </form>
                              </div>
                            ))}
                          </div>
                        ) : <span className="small muted">مفيش طالب مرتبط</span>}
                      </td>
                      <td className="small muted">{fmtDateTime(parent.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="small muted">مفيش حسابات أولياء أمور {term ? 'مطابقة للبحث' : 'لسه'}.</p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>طلاب عندهم كود ولسه محدش ربطهم</h2>
          <span className="small muted">{num(unlinked.length)}</span>
        </div>
        <div className="panel-body">
          {unlinked.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>الطالب</th><th>الموبايل</th><th>الصف</th><th>كود ولي الأمر</th></tr></thead>
                <tbody>
                  {unlinked.map((student) => (
                    <tr key={student.id}>
                      <td><a href={`/admin/students/${student.id}`}>{student.name}</a></td>
                      <td className="num" dir="ltr">{fmtPhone(student.phone)}</td>
                      <td className="small muted">{gradeLabel(student.grade)}</td>
                      <td>
                        <form action={parentRegenerateCode} className="row" style={{ gap: 6 }}>
                          <input type="hidden" name="studentId" value={student.id} />
                          <button className="btn btn-quiet btn-sm" type="submit">كود جديد</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="small muted">كل الطلاب اللي عندهم كود متربطين.</p>}
        </div>
      </section>
    </>
  );
}
