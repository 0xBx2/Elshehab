import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { prisma, uploadPath } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { courseAccess, hasLessonPurchase, lessonAccess } from '@/lib/access';
import { emailGate } from '@/lib/verify-gate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function notFound(message = 'الملف مش موجود') {
  return new Response(message, { status: 404 });
}

function forbidden() {
  return new Response('محتاج اشتراك في الدرس عشان تفتح الملف ده', { status: 403 });
}

/**
 * بيرجّع الملف على أجزاء (Range) عشان الفيديو يتقدّم ويتأخر بسهولة.
 */
function streamFile(filePath, contentType, displayName, rangeHeader, disposition = 'inline') {
  const stat = fs.statSync(filePath);
  const size = stat.size;
  const safeName = encodeURIComponent(displayName || path.basename(filePath));

  const headers = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': disposition === 'attachment' ? 'private, no-store' : 'private, max-age=0, must-revalidate',
    'Content-Disposition': `${disposition}; filename*=UTF-8''${safeName}`,
  };

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      let start = match[1] === '' ? null : Number(match[1]);
      let end = match[2] === '' ? null : Number(match[2]);

      if (start === null && end !== null) {
        // آخر N بايت
        start = Math.max(0, size - end);
        end = size - 1;
      } else if (start !== null && end === null) {
        end = size - 1;
      }

      if (start === null || Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
        return new Response('', {
          status: 416,
          headers: { 'Content-Range': `bytes */${size}` },
        });
      }

      end = Math.min(end, size - 1);
      const stream = fs.createReadStream(filePath, { start, end });
      return new Response(Readable.toWeb(stream), {
        status: 206,
        headers: {
          ...headers,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': String(end - start + 1),
        },
      });
    }
  }

  const stream = fs.createReadStream(filePath);
  return new Response(Readable.toWeb(stream), {
    status: 200,
    headers: { ...headers, 'Content-Length': String(size) },
  });
}

export async function GET(request, { params }) {
  const { kind, id } = await params;
  const user = await getCurrentUser();

  let fileName = null;
  let displayName = '';
  // التحميل قرار سيرفر، مش زرار مخفي: ?dl=1 بيترفض للمذكرة المحددة «قراءة بس»
  // التحميل مسموح للمذكرات بس؛ الفيديو وإيصال الشحن inline دايمًا
  let wantsDownload = kind === 'material' && new URL(request.url).searchParams.get('dl') === '1';

  // حساب مش متأكد بريده مايشوفش أي ملف مدفوع
  if (user && kind !== 'topup') {
    const blocked = await emailGate(user);
    if (blocked) return forbidden();
  }

  if (kind === 'video') {
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      select: { id: true, videoFile: true, title: true, isFree: true, courseId: true, publishAt: true, course: { select: { isPublished: true } } },
    });
    if (!lesson || !lesson.videoFile) return notFound();

    // موعد النشر بيتفرض هنا كمان، مش في الصفحة بس: الملف نفسه مايتسرّبش قبل معاده
    if (user?.role !== 'admin') {
      if (!lesson.course?.isPublished) return forbidden();
      if (lesson.publishAt && lesson.publishAt.getTime() > Date.now()) return forbidden();
    }

    const access = await lessonAccess(user, lesson);
    if (!access.allowed) return forbidden();

    fileName = lesson.videoFile;
    displayName = `${lesson.title}${path.extname(lesson.videoFile) || '.mp4'}`;
  } else if (kind === 'topup') {
    const request = await prisma.topupRequest.findUnique({
      where: { id },
      select: { screenshot: true, userId: true },
    });
    if (!request || !request.screenshot) return notFound();
    if (!user) return forbidden();
    if (user.role !== 'admin' && user.id !== request.userId) return forbidden();

    fileName = request.screenshot;
    displayName = 'إثبات التحويل';
  } else if (kind === 'material') {
    const material = await prisma.material.findUnique({
      where: { id },
      select: {
        fileName: true,
        title: true,
        courseId: true,
        lessonId: true,
        downloadPolicy: true,
        lesson: { select: { isFree: true, publishAt: true, id: true, courseId: true } },
        course: { select: { isPublished: true } },
      },
    });
    if (!material || !material.fileName) return notFound();

    if (user?.role !== 'admin') {
      if (!material.course?.isPublished) return forbidden();
      if (material.lesson?.publishAt && material.lesson.publishAt.getTime() > Date.now()) return forbidden();
    }

    // مذكرة مربوطة بحصة: نفس قاعدة وصول الحصة. مربوطة بالكورس بس: وصول الكورس
    const access = material.lesson
      ? await lessonAccess(user, { id: material.lesson.id, courseId: material.lesson.courseId, isFree: material.lesson.isFree })
      : await courseAccess(user, material.courseId);
    if (!access.allowed) return forbidden();

    // «قراءة بس» معناها إن مسار التحميل نفسه مقفول — مش إن الزرار مخفي
    if (wantsDownload && user?.role !== 'admin' && material.downloadPolicy !== 'download') {
      return new Response('المذكرة دي للقراءة جوه المنصة بس. التحميل مش متاح.', { status: 403 });
    }
    fileName = material.fileName;
    displayName = material.title;
  } else {
    return notFound();
  }

  let filePath;
  try {
    filePath = uploadPath(fileName);
  } catch {
    return notFound();
  }

  if (!fs.existsSync(filePath)) return notFound();

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const name = displayName.toLowerCase().endsWith(ext) ? displayName : `${displayName}${ext}`;

  return streamFile(filePath, contentType, name, request.headers.get('range'), wantsDownload ? 'attachment' : 'inline');
}
