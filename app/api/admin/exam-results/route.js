import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { fmtDateTime } from '@/lib/format';
import { csvResponse } from '@/lib/csv';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return new Response('غير مسموح', { status: 403 });

  const url = new URL(request.url);
  const examId = url.searchParams.get('examId') || '';
  const exam = examId ? await prisma.exam.findUnique({ where: { id: examId }, select: { title: true, passScore: true, course: { select: { title: true } } } }) : null;
  if (!exam) return new Response('الامتحان مش موجود', { status: 404 });

  const attempts = await prisma.attempt.findMany({
    where: { examId, status: 'submitted' },
    orderBy: [{ score: 'desc' }, { submittedAt: 'asc' }],
    take: 20000,
    select: { score: true, submittedAt: true, user: { select: { name: true, phone: true, grade: true } } },
  });

  const rows = attempts.map((attempt) => [
    attempt.user.name,
    attempt.user.phone,
    attempt.user.grade || '',
    attempt.score,
    attempt.score >= exam.passScore ? 'ناجح' : 'راسب',
    fmtDateTime(attempt.submittedAt),
  ]);

  const passed = attempts.filter((attempt) => attempt.score >= exam.passScore).length;
  const average = attempts.length ? Math.round(attempts.reduce((sum, row) => sum + row.score, 0) / attempts.length) : 0;
  rows.push([], ['المتوسط', average, 'الناجحون', passed, 'من', attempts.length]);

  return csvResponse(
    `exam-${exam.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.csv`,
    ['الطالب', 'الموبايل', 'الصف', 'الدرجة', 'النتيجة', 'وقت التسليم'],
    rows,
  );
}
