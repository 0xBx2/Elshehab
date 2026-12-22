import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { fmtDate, gradeLabel } from '@/lib/format';
import { csvResponse } from '@/lib/csv';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return new Response('غير مسموح', { status: 403 });

  // حد أقصى للتصدير: ملف بحجم غير محدود بيقفل السيرفر
  const students = await prisma.user.findMany({
    where: { role: 'student' },
    orderBy: { createdAt: 'asc' },
    take: 20000,
    select: {
      name: true,
      phone: true,
      guardianPhone: true,
      grade: true,
      isActive: true,
      createdAt: true,
      lastLoginAt: true,
      enrollments: { select: { expiresAt: true, course: { select: { title: true } } } },
      wallet: { select: { amount: true } },
    },
  });

  const rows = students.map((student) => {
    const balance = student.wallet.reduce((sum, entry) => sum + entry.amount, 0);
    const active = student.enrollments.filter((row) => !row.expiresAt || row.expiresAt.getTime() > Date.now());
    return [
      student.name,
      student.phone,
      student.guardianPhone || '',
      student.grade ? gradeLabel(student.grade) : '',
      student.isActive ? 'نشط' : 'موقوف',
      active.map((row) => row.course.title).join(' | '),
      active.length,
      balance,
      fmtDate(student.createdAt),
      student.lastLoginAt ? fmtDate(student.lastLoginAt) : '',
    ];
  });

  return csvResponse(
    `students-${new Date().toISOString().slice(0, 10)}.csv`,
    ['الاسم', 'الموبايل', 'موبايل ولي الأمر', 'الصف', 'حالة الحساب', 'الدروس المفتوحة', 'عددها', 'الرصيد', 'تاريخ التسجيل', 'آخر دخول'],
    rows,
  );
}
