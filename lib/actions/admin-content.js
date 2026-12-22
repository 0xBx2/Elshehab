'use server';

import fs from 'node:fs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma, uploadPath } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { bool, safeInt } from '@/lib/format';
import { audit } from '@/lib/audit';
import { notifyCourseStudents } from '@/lib/notify';
import { withQuery } from '@/lib/url';

function text(formData, key, fallback = '') {
  const value = formData.get(key);
  return value === null ? fallback : String(value).trim();
}

function int(formData, key, fallback = 0) {
  return safeInt(formData.get(key), fallback);
}

function bump(paths) {
  for (const path of paths) revalidatePath(path);
}

/** بيرجّع مسار داخلي آمن (من غير // أو سكيم). */
function safePath(value, fallback) {
  const raw = String(value || '').trim();
  if (!raw.startsWith('/admin')) return fallback;
  if (raw.startsWith('//') || raw.includes('://') || raw.includes('\\')) return fallback;
  return raw;
}

/* ============================ الدروس ============================ */

export async function courseCreate(formData) {
  const actor = await requireAdmin();

  const title = text(formData, 'title');
  if (!title) redirect('/admin/courses?err=' + encodeURIComponent('اسم الدرس مطلوب'));

  const course = await prisma.course.create({
    data: {
      title,
      grade: text(formData, 'grade') || null,
      track: text(formData, 'track') || null,
      subtitle: text(formData, 'subtitle') || null,
      description: text(formData, 'description') || null,
      price: Math.max(0, int(formData, 'price')),
      accent: text(formData, 'accent', 'blue') || 'blue',
      sortOrder: int(formData, 'sortOrder'),
      isPublished: bool(formData.get('isPublished')),
    },
  });

  bump(['/', '/courses']);

  await audit({ actor, action: 'course.create', targetType: 'course', targetId: course.id, meta: String('درس جديد') });
  redirect(`/admin/courses/${course.id}?ok=` + encodeURIComponent('تم إنشاء الدرس'));
}

export async function courseUpdate(formData) {
  const actor = await requireAdmin();

  const id = text(formData, 'id');
  const title = text(formData, 'title');
  if (!id || !title) redirect('/admin/courses?err=' + encodeURIComponent('بيانات ناقصة'));

  await prisma.course.update({
    where: { id },
    data: {
      title,
      grade: text(formData, 'grade') || null,
      track: text(formData, 'track') || null,
      subtitle: text(formData, 'subtitle') || null,
      description: text(formData, 'description') || null,
      price: Math.max(0, int(formData, 'price')),
      accent: text(formData, 'accent', 'blue') || 'blue',
      sortOrder: int(formData, 'sortOrder'),
      isPublished: bool(formData.get('isPublished')),
    },
  });

  bump(['/', '/courses', `/courses/${id}`, `/admin/courses/${id}`]);

  await audit({ actor, action: 'course.update', targetType: 'course', targetId: id, meta: String(title) });
  redirect(`/admin/courses/${id}?ok=` + encodeURIComponent('تم حفظ الدرس'));
}

export async function courseDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/courses');

  const lessons = await prisma.lesson.findMany({ where: { courseId: id }, select: { videoFile: true } });
  const materials = await prisma.material.findMany({ where: { courseId: id }, select: { fileName: true } });

  await prisma.course.delete({ where: { id } });
  await audit({ actor, action: 'course.delete', targetType: 'course', targetId: id });

  // نمسح الملفات المرفوعة بتاعة الدرس من على القرص
  for (const item of [...lessons, ...materials]) {
    const name = item.videoFile || item.fileName;
    if (!name) continue;
    try {
      fs.unlinkSync(uploadPath(name));
    } catch {
      /* الملف مش موجود: مفيش مشكلة */
    }
  }

  bump(['/', '/courses', '/admin/courses']);
  redirect('/admin/courses?ok=' + encodeURIComponent('تم حذف الدرس'));
}

/* ============================ الحصص ============================ */

export async function lessonCreate(formData) {
  const actor = await requireAdmin();
  const courseId = text(formData, 'courseId');
  const title = text(formData, 'title');
  if (!courseId || !title) redirect(`/admin/courses/${courseId}?err=` + encodeURIComponent('عنوان الحصة مطلوب'));

  const count = await prisma.lesson.count({ where: { courseId } });

  const lesson = await prisma.lesson.create({
    data: {
      courseId,
      title,
      summary: text(formData, 'summary') || null,
      videoUrl: text(formData, 'videoUrl') || null,
      duration: int(formData, 'duration') || null,
      isFree: bool(formData.get('isFree')),
      price: Math.max(0, int(formData, 'price')),
      sortOrder: count,
    },
  });

  // الحصة الجديدة بتوصل للطلاب المشتركين في الدرس — بس لو الدرس نفسه منشور
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { isPublished: true, title: true } });
  if (course && course.isPublished) {
    await notifyCourseStudents(courseId, {
      type: 'lesson',
      title: `حصة جديدة: ${title}`,
      body: lesson.summary || course.title,
      href: `/courses/${courseId}/lessons/${lesson.id}`,
    });
  }

  bump(['/', '/courses', `/courses/${courseId}`, `/admin/courses/${courseId}`, '/notifications']);

  await audit({ actor, action: 'lesson.create', targetType: 'lesson', targetId: lesson.id, meta: title });
  redirect(`/admin/courses/${courseId}?ok=` + encodeURIComponent('تمت إضافة الحصة'));
}

export async function lessonUpdate(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const courseId = text(formData, 'courseId');
  if (!id || !courseId) redirect('/admin/courses');

  const removeVideo = bool(formData.get('removeVideo'));
  const current = removeVideo
    ? await prisma.lesson.findUnique({ where: { id }, select: { videoFile: true } })
    : null;

  await prisma.lesson.update({
    where: { id },
    data: {
      title: text(formData, 'title'),
      summary: text(formData, 'summary') || null,
      videoUrl: text(formData, 'videoUrl') || null,
      duration: int(formData, 'duration') || null,
      isFree: bool(formData.get('isFree')),
      publishAt: scheduleValue(formData),
      price: Math.max(0, int(formData, 'price')),
      sortOrder: int(formData, 'sortOrder'),
      ...(removeVideo ? { videoFile: null } : {}),
    },
  });

  if (current?.videoFile) {
    try {
      fs.unlinkSync(uploadPath(current.videoFile));
    } catch {
      /* الملف مش موجود */
    }
  }

  bump(['/', '/courses', `/courses/${courseId}`, `/admin/courses/${courseId}`, `/admin/courses/${courseId}/lessons/${id}`]);

  await audit({ actor, action: 'lesson.update', targetType: 'lesson', targetId: id, meta: String('-') });
  redirect(`/admin/courses/${courseId}/lessons/${id}?ok=` + encodeURIComponent('تم حفظ الحصة'));
}

export async function lessonDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const courseId = text(formData, 'courseId');
  if (!id) redirect('/admin/courses');

  const lesson = await prisma.lesson.findUnique({ where: { id }, select: { videoFile: true } });
  await prisma.lesson.delete({ where: { id } });
  await audit({ actor, action: 'lesson.delete', targetType: 'lesson', targetId: id });

  if (lesson?.videoFile) {
    try {
      fs.unlinkSync(uploadPath(lesson.videoFile));
    } catch {
      /* الملف مش موجود */
    }
  }

  bump(['/', '/courses', `/courses/${courseId}`, `/admin/courses/${courseId}`]);
  redirect(`/admin/courses/${courseId}?ok=` + encodeURIComponent('تم حذف الحصة'));
}

/* ============================ المذكرات ============================ */

export async function materialCreateLink(formData) {
  const actor = await requireAdmin();
  const courseId = text(formData, 'courseId');
  const lessonId = text(formData, 'lessonId') || null;
  const title = text(formData, 'title');
  const url = text(formData, 'externalUrl');
  const back = safePath(formData.get('back'), `/admin/courses/${courseId}`);

  if (!courseId || !title || !url) {
    redirect(withQuery(back, 'err', 'العنوان واللينك مطلوبين'));
  }

  await prisma.material.create({
    data: { courseId, lessonId, title, externalUrl: url, sortOrder: 0 },
  });

  bump(['/courses', `/courses/${courseId}`, back]);

  await audit({ actor, action: 'material.create', targetType: 'course', targetId: courseId, meta: title });
  redirect(withQuery(back, 'ok', 'تمت إضافة المذكرة'));
}

export async function materialDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const back = safePath(formData.get('back'), '/admin/courses');

  const material = await prisma.material.findUnique({ where: { id } });
  if (!material) redirect(back);

  await prisma.material.delete({ where: { id } });

  if (material.fileName) {
    try {
      fs.unlinkSync(uploadPath(material.fileName));
    } catch {
      /* الملف مش موجود */
    }
  }

  bump(['/courses', `/courses/${material.courseId}`, back]);

  await audit({ actor, action: 'material.delete', targetType: 'material', targetId: id, meta: String('-') });
  redirect(withQuery(back, 'ok', 'تم حذف المذكرة'));
}

/** قراءة بس ولا تحميل كمان — قرار لكل مذكرة على حدة. */
export async function materialDownloadPolicy(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const back = safePath(formData.get('back'), '/admin/courses');
  const allow = String(formData.get('policy') || '') === 'download';

  const material = await prisma.material.findUnique({ where: { id }, select: { id: true, title: true, courseId: true } });
  if (!material) redirect(back);

  await prisma.material.update({
    where: { id },
    data: { downloadPolicy: allow ? 'download' : 'view' },
  });

  bump(['/courses', `/courses/${material.courseId}`, back]);
  await audit({
    actor,
    action: allow ? 'material.download_allowed' : 'material.download_blocked',
    targetType: 'material',
    targetId: id,
    meta: material.title,
  });
  redirect(withQuery(back, 'ok', allow ? 'التحميل بقى مسموح للمذكرة دي' : 'المذكرة بقت قراءة بس'));
}

/* ============================ الامتحانات ============================ */

/** نشر مجدول: تاريخ من datetime-local، أو null لو مفيش. */
function scheduleValue(formData) {
  const raw = text(formData, 'publishAt');
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function examCreate(formData) {
  const actor = await requireAdmin();
  const courseId = text(formData, 'courseId');
  const title = text(formData, 'title');
  if (!courseId || !title) redirect(`/admin/courses/${courseId}?err=` + encodeURIComponent('عنوان الامتحان مطلوب'));

  const exam = await prisma.exam.create({
    data: {
      courseId,
      lessonId: text(formData, 'lessonId') || null,
      title,
      description: text(formData, 'description') || null,
      durationMinutes: Math.max(1, int(formData, 'durationMinutes', 30)),
      passScore: Math.min(100, Math.max(1, int(formData, 'passScore', 50))),
      maxAttempts: Math.max(1, int(formData, 'maxAttempts', 3)),
      isPublished: bool(formData.get('isPublished')),
      publishAt: scheduleValue(formData),
      shuffleQuestions: bool(formData.get('shuffleQuestions')),
    },
  });

  if (exam.isPublished) {
    await notifyCourseStudents(courseId, {
      type: 'exam',
      title: `امتحان جديد: ${title}`,
      body: `${exam.durationMinutes} دقيقة · النجاح من ${exam.passScore}٪ · ${exam.maxAttempts} محاولات`,
      href: `/exams/${exam.id}`,
    });
  }

  bump(['/courses', `/courses/${courseId}`, `/admin/courses/${courseId}`, '/notifications']);

  await audit({ actor, action: 'exam.create', targetType: 'exam', targetId: exam.id, meta: title });
  redirect(`/admin/exams/${exam.id}?ok=` + encodeURIComponent('تم إنشاء الامتحان — ضيف الأسئلة والإجابات'));
}

export async function examUpdate(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/courses');

  const before = await prisma.exam.findUnique({ where: { id }, select: { isPublished: true } });

  const exam = await prisma.exam.update({
    where: { id },
    data: {
      title: text(formData, 'title'),
      description: text(formData, 'description') || null,
      durationMinutes: Math.max(1, int(formData, 'durationMinutes', 30)),
      passScore: Math.min(100, Math.max(1, int(formData, 'passScore', 50))),
      maxAttempts: Math.max(1, int(formData, 'maxAttempts', 3)),
      isPublished: bool(formData.get('isPublished')),
      publishAt: scheduleValue(formData),
      shuffleQuestions: bool(formData.get('shuffleQuestions')),
    },
  });

  // النشر بعد ما كان مخفي: دي أول مرة الطلاب يشوفوا الامتحان، فبيتبعتلهم إشعار
  if (exam.isPublished && before && !before.isPublished) {
    await notifyCourseStudents(exam.courseId, {
      type: 'exam',
      title: `امتحان جديد: ${exam.title}`,
      body: `${exam.durationMinutes} دقيقة · النجاح من ${exam.passScore}٪ · ${exam.maxAttempts} محاولات`,
      href: `/exams/${exam.id}`,
    });
  }

  bump(['/courses', `/courses/${exam.courseId}`, `/admin/exams/${id}`, `/admin/courses/${exam.courseId}`, '/notifications']);

  await audit({ actor, action: 'exam.update', targetType: 'exam', targetId: id, meta: String('-') });
  redirect(`/admin/exams/${id}?ok=` + encodeURIComponent('تم حفظ الامتحان'));
}

export async function examDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  if (!id) redirect('/admin/courses');

  const exam = await prisma.exam.delete({ where: { id } });
  await audit({ actor, action: 'exam.delete', targetType: 'exam', targetId: id, meta: exam.title });
  bump(['/courses', `/courses/${exam.courseId}`, `/admin/courses/${exam.courseId}`]);
  redirect(`/admin/courses/${exam.courseId}?ok=` + encodeURIComponent('تم حذف الامتحان'));
}

/* ============================ الأسئلة ============================ */

function readQuestion(formData) {
  const options = [1, 2, 3, 4, 5, 6]
    .map((n) => text(formData, `opt${n}`))
    .filter((value) => value.length > 0);

  // التحقق من السيرفر مش من required في HTML: نص، اختيارين على الأقل، وإجابة جوه النطاق
  const body = text(formData, 'text');
  if (!body) return { error: 'نص السؤال مطلوب' };
  if (options.length < 2) return { error: 'السؤال محتاج اختيارين على الأقل' };
  const correct = int(formData, 'correctIndex');
  if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) {
    return { error: 'الإجابة الصحيحة لازم تكون من الاختيارات المكتوبة' };
  }

  const topic = text(formData, 'topic');
  const difficulty = text(formData, 'difficulty');

  return {
    topic: topic || null,
    difficulty: ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : null,
    text: body,
    options: JSON.stringify(options),
    correctIndex: correct,
    points: Math.max(1, int(formData, 'points', 1)),
    explanation: text(formData, 'explanation') || null,
    sortOrder: int(formData, 'sortOrder'),
  };
}

export async function questionCreate(formData) {
  const actor = await requireAdmin();
  const examId = text(formData, 'examId');
  const data = readQuestion(formData);
  if (!examId) redirect('/admin/exams');
  if (data.error) redirect(`/admin/exams/${examId}?err=` + encodeURIComponent(data.error));

  await prisma.question.create({ data: { examId, ...data } });

  bump([`/admin/exams/${examId}`]);

  await audit({ actor, action: 'question.create', targetType: 'exam', targetId: examId, meta: data.text.slice(0, 60) });
  redirect(`/admin/exams/${examId}?ok=` + encodeURIComponent('تمت إضافة السؤال'));
}

export async function questionUpdate(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const examId = text(formData, 'examId');
  const data = readQuestion(formData);
  if (!id) redirect(`/admin/exams/${examId}`);
  if (data.error) redirect(`/admin/exams/${examId}?err=` + encodeURIComponent(data.error));

  await prisma.question.update({ where: { id }, data });

  bump([`/admin/exams/${examId}`]);

  await audit({ actor, action: 'question.update', targetType: 'question', targetId: id, meta: String('-') });
  redirect(`/admin/exams/${examId}?ok=` + encodeURIComponent('تم حفظ السؤال'));
}

export async function questionDelete(formData) {
  const actor = await requireAdmin();
  const id = text(formData, 'id');
  const examId = text(formData, 'examId');
  if (!id) redirect(`/admin/exams/${examId}`);

  await prisma.question.delete({ where: { id } });

  bump([`/admin/exams/${examId}`]);

  await audit({ actor, action: 'question.delete', targetType: 'question', targetId: id, meta: String('-') });
  redirect(`/admin/exams/${examId}?ok=` + encodeURIComponent('تم حذف السؤال'));
}
