import { prisma } from '@/lib/db';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { fmtDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

function csv(rows) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '');
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(','),
    )
    .join('\r\n');
}

/** تصدير CSV لبيانات الأستاذ — للأدمن بس. */
export async function GET(request, { params }) {
  const user = await getCurrentUser();
  if (!user || !isAdmin(user)) return new Response('ممنوع', { status: 403 });

  const { type } = await params;
  let rows = [];
  let name = 'report';

  if (type === 'students') {
    name = 'students';
    const students = await prisma.user.findMany({
      where: { role: 'student' },
      orderBy: { createdAt: 'desc' },
      select: { name: true, phone: true, grade: true, createdAt: true, enrollments: { select: { course: { select: { title: true } }, expiresAt: true } } },
    });
    rows = [
      ['الاسم', 'الموبايل', 'الصف', 'تاريخ التسجيل', 'الدروس المشترك فيها', 'آخر اشتراك لحد'],
      ...students.map((student) => [
        student.name,
        student.phone,
        student.grade || '',
        fmtDate(student.createdAt),
        student.enrollments.map((enrollment) => enrollment.course?.title).join(' | '),
        student.enrollments.map((enrollment) => (enrollment.expiresAt ? fmtDate(enrollment.expiresAt) : 'مفتوح')).join(' | '),
      ]),
    ];
  } else if (type === 'revenue') {
    name = 'revenue';
    const [topups, purchases] = await Promise.all([
      prisma.topupRequest.findMany({ orderBy: { createdAt: 'desc' }, select: { amount: true, status: true, reference: true, createdAt: true, reviewedAt: true, user: { select: { name: true, phone: true } } } }),
      prisma.lessonPurchase.findMany({ orderBy: { createdAt: 'desc' }, select: { amount: true, createdAt: true, user: { select: { name: true, phone: true } }, lesson: { select: { title: true } } } }),
    ]);
    rows = [
      ['النوع', 'الطالب', 'الموبايل', 'المبلغ', 'الحالة', 'التاريخ', 'ملاحظة'],
      ...topups.map((topup) => ['شحن رصيد', topup.user?.name, topup.user?.phone, topup.amount, topup.status, fmtDate(topup.reviewedAt || topup.createdAt), topup.reference]),
      ...purchases.map((purchase) => ['شراء حصة', purchase.user?.name, purchase.user?.phone, purchase.amount, 'مدفوع', fmtDate(purchase.createdAt), purchase.lesson?.title]),
    ];
  } else if (type === 'exams') {
    name = 'exams';
    const attempts = await prisma.attempt.findMany({
      where: { status: 'submitted' },
      orderBy: { submittedAt: 'desc' },
      select: { score: true, total: true, submittedAt: true, exam: { select: { title: true } }, user: { select: { name: true, phone: true } } },
    });
    rows = [
      ['الامتحان', 'الطالب', 'الموبايل', 'الدرجة', 'من', 'النسبة', 'التاريخ'],
      ...attempts.map((attempt) => [
        attempt.exam?.title,
        attempt.user?.name,
        attempt.user?.phone,
        attempt.score,
        attempt.total,
        attempt.total ? `${Math.round((attempt.score / attempt.total) * 100)}%` : '',
        fmtDate(attempt.submittedAt),
      ]),
    ];
  } else {
    return new Response('نوع التقرير مش موجود', { status: 404 });
  }

  const body = `\uFEFF${csv(rows)}`;
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
