'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireAdmin, requireUser, requireVerified } from '@/lib/auth';
import { courseAccess } from '@/lib/access';
import { safeInt } from '@/lib/format';
import { rateLimit } from '@/lib/ratelimit';
import { audit } from '@/lib/audit';
import { notifyCourseStudents } from '@/lib/notify';

function text(formData, key, fallback = '') {
  const value = formData.get(key);
  return value === null ? fallback : String(value).trim();
}

function back(path, params) {
  const search = new URLSearchParams(params).toString();
  redirect(`${path}${search ? `?${search}` : ''}`);
}

/* ------------------------------ الأدمن ------------------------------ */

export async function assignmentCreate(formData) {
  const admin = await requireAdmin();

  const courseId = text(formData, 'courseId');
  const lessonId = text(formData, 'lessonId');
  const title = text(formData, 'title');
  const description = text(formData, 'description');
  const dueRaw = text(formData, 'dueAt');
  const maxScore = Math.min(Math.max(safeInt(formData.get('maxScore'), 10), 1), 100);

  if (!courseId || !title) back('/admin/homework', { err: 'الكورس واسم الواجب مطلوبين' });

  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) back('/admin/homework', { err: 'الكورس مش موجود' });

  if (lessonId) {
    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson || lesson.courseId !== courseId) back('/admin/homework', { err: 'الحصة مش تابعة للكورس' });
  }

  const dueAt = dueRaw ? new Date(dueRaw) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) back('/admin/homework', { err: 'تاريخ التسليم مش صحيح' });

  const publishRaw = text(formData, 'publishAt');
  const publishAt = publishRaw ? new Date(publishRaw) : null;
  if (publishAt && Number.isNaN(publishAt.getTime())) back('/admin/homework', { err: 'وقت النشر مش صحيح' });

  const assignment = await prisma.assignment.create({
    data: { courseId, lessonId: lessonId || null, title, description: description || null, dueAt, maxScore, publishAt },
  });

  // إشعار الطلاب بس لو الواجب ظاهر دلوقتي — المجدول بيتبعتله إشعار لما يفتح (مفيش cron)
  if (!publishAt || publishAt.getTime() <= Date.now()) await notifyCourseStudents(courseId, {
    type: 'homework',
    title,
    body: description || `الدرجة من ${maxScore}${dueAt ? ` · آخر ميعاد ${dueAt.toISOString().slice(0, 10)}` : ''}`,
    href: '/homework',
  });
  await audit({ actor: admin, action: 'assignment.create', targetType: 'Assignment', targetId: assignment.id, meta: JSON.stringify({ title, courseId, lessonId: lessonId || null }) });
  revalidatePath('/admin/homework');
  revalidatePath('/homework');
  back('/admin/homework', { ok: 'الواجب اتضاف' });
}

export async function assignmentToggle(formData) {
  const admin = await requireAdmin();
  const id = text(formData, 'id');
  const assignment = await prisma.assignment.findUnique({ where: { id } });
  if (!assignment) back('/admin/homework', { err: 'الواجب مش موجود' });

  await prisma.assignment.update({ where: { id }, data: { isPublished: !assignment.isPublished } });
  if (!assignment.isPublished) {
    await notifyCourseStudents(assignment.courseId, {
      type: 'homework',
      title: assignment.title,
      body: assignment.description || null,
      href: '/homework',
    });
  }
  await audit({ actor: admin, action: 'assignment.toggle', targetType: 'Assignment', targetId: id, meta: JSON.stringify({ isPublished: !assignment.isPublished }) });
  revalidatePath('/admin/homework');
  revalidatePath('/homework');
  back('/admin/homework', { ok: assignment.isPublished ? 'الواجب اتخبى' : 'الواجب اتنشر' });
}

export async function assignmentDelete(formData) {
  const admin = await requireAdmin();
  const id = text(formData, 'id');
  const assignment = await prisma.assignment.findUnique({ where: { id }, include: { submissions: true } });
  if (!assignment) back('/admin/homework', { err: 'الواجب مش موجود' });

  await prisma.assignment.delete({ where: { id } });
  await audit({ actor: admin, action: 'assignment.delete', targetType: 'Assignment', targetId: id, meta: JSON.stringify({
    title: assignment.title,
    submissions: assignment.submissions.length,
  }) });
  revalidatePath('/admin/homework');
  revalidatePath('/homework');
  back('/admin/homework', { ok: 'الواجب اتحذف مع تسليماته' });
}

export async function submissionGrade(formData) {
  const admin = await requireAdmin();
  const id = text(formData, 'id');
  const rawScore = text(formData, 'score');
  const feedback = text(formData, 'feedback');

  const submission = await prisma.submission.findUnique({ where: { id }, include: { assignment: true } });
  if (!submission) back('/admin/homework', { err: 'التسليم مش موجود' });

  if (rawScore === '') {
    await prisma.submission.update({ where: { id }, data: { score: null, feedback: feedback || null, gradedAt: null, gradedById: null } });
    await audit({ actor: admin, action: 'submission.ungrade', targetType: 'Submission', targetId: id, meta: JSON.stringify({}) });
    revalidatePath('/admin/homework');
    revalidatePath('/homework');
    back('/admin/homework', { ok: 'الدرجة اتشالت' });
  }

  const score = safeInt(rawScore, -1);
  if (score < 0 || score > submission.assignment.maxScore) {
    back('/admin/homework', { err: `الدرجة لازم تكون بين 0 و${submission.assignment.maxScore}` });
  }

  await prisma.submission.update({
    where: { id },
    data: { score, feedback: feedback || null, gradedAt: new Date(), gradedById: admin.id },
  });
  await audit({ actor: admin, action: 'submission.grade', targetType: 'Submission', targetId: id, meta: JSON.stringify({ score, assignmentId: submission.assignmentId }) });
  revalidatePath('/admin/homework');
  revalidatePath('/homework');
  back('/admin/homework', { ok: 'الدرجة اتسجلت' });
}

/* ------------------------------ الطالب ------------------------------ */

export async function submissionCreate(formData) {
  const user = await requireVerified('/homework');
  const limit = rateLimit(`hw-submit:${user.id}`, 30, 60 * 60 * 1000);
  if (!limit.ok) back('/homework', { err: 'سلّمت واجبات كتير في وقت قصير. استنى شوية وجرّب تاني.' });
  const assignmentId = text(formData, 'assignmentId');
  const body = text(formData, 'text');

  const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId } });
  if (!assignment || !assignment.isPublished) back('/homework', { err: 'الواجب مش متاح' });
  // النشر المجدول بيتفرض هنا كمان، مش في الصفحة بس
  if (assignment.publishAt && assignment.publishAt.getTime() > Date.now()) back('/homework', { err: 'الواجب لسه ما نزلش' });
  if (assignment.dueAt && assignment.dueAt.getTime() < Date.now()) back('/homework', { err: 'ميعاد تسليم الواجب خلص' });

  const access = await courseAccess(user, assignment.courseId);
  if (!access.allowed) back('/homework', { err: 'الواجب ده لحصص مشتركتكش' });

  if (body.length < 5) back('/homework', { err: 'اكتب إجابتك الأول' });
  if (body.length > 5000) back('/homework', { err: 'الإجابة طويلة جدًا (الحد 5000 حرف)' });

  const existing = await prisma.submission.findUnique({
    where: { assignmentId_userId: { assignmentId, userId: user.id } },
  });
  if (existing) {
    // الشرط جوّه التحديث نفسه: لو الأدمن صحّح في نفس اللحظة، التعديل مايمرّش
    const updated = await prisma.submission.updateMany({
      where: { id: existing.id, userId: user.id, gradedAt: null },
      data: { text: body, submittedAt: new Date() },
    });
    if (updated.count === 0) back('/homework', { err: 'التسليم اتصحح خلاص، مش بيتعدل' });
    revalidatePath('/homework');
    back('/homework', { ok: 'التسليم اتحدّث' });
  }

  await prisma.submission.create({ data: { assignmentId, userId: user.id, text: body } });
  await audit({ actor: user, action: 'submission.create', targetType: 'Submission', targetId: assignmentId, meta: JSON.stringify({ assignmentId }) });
  revalidatePath('/homework');
  back('/homework', { ok: 'التسليم وصل' });
}
