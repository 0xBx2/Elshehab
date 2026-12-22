import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import Busboy from 'busboy';
import { prisma, uploadDir, uploadPath } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logError } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED = {
  video: ['.mp4', '.m4v', '.webm', '.mov', '.ogg'],
  material: ['.pdf', '.zip', '.doc', '.docx', '.png', '.jpg', '.jpeg'],
};

/**
 * بصمة أول بايتات الملف — الامتداد لوحده مش دليل، المتصفح بيبعت أي اسم.
 * كل امتداد مسموح له بصمة أو أكتر، والملف لازم يطابق واحدة منها.
 */
const SIGNATURES = {
  '.pdf': [[0x25, 0x50, 0x44, 0x46]], // %PDF
  '.png': [[0x89, 0x50, 0x4e, 0x47]],
  '.jpg': [[0xff, 0xd8, 0xff]],
  '.jpeg': [[0xff, 0xd8, 0xff]],
  '.zip': [[0x50, 0x4b, 0x03, 0x04], [0x50, 0x4b, 0x05, 0x06]],
  '.docx': [[0x50, 0x4b, 0x03, 0x04]],
  '.doc': [[0xd0, 0xcf, 0x11, 0xe0]],
  '.webm': [[0x1a, 0x45, 0xdf, 0xa3]],
  '.ogg': [[0x4f, 0x67, 0x67, 0x53]],
};

function matchesSignature(head, ext) {
  const expected = SIGNATURES[ext];
  if (!expected) return true; // mp4/mov/m4v بتتفحص في الدالة اللي تحت
  return expected.some((sig) => sig.every((byte, index) => head[index] === byte));
}

/** mp4/mov/m4v: صندوق ftyp عند البايت 4 */
function looksLikeMp4(head) {
  return head.length >= 8 && head.subarray(4, 8).toString('ascii') === 'ftyp';
}

function verifyFileContent(filePath, ext) {
  const fd = fs.openSync(filePath, 'r');
  const head = Buffer.alloc(16);
  try {
    fs.readSync(fd, head, 0, 16, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (['.mp4', '.mov', '.m4v'].includes(ext)) return looksLikeMp4(head);
  return matchesSignature(head, ext);
}

function fail(message, status = 400) {
  return new Response(message, { status });
}

function backUrl(value, fallback) {
  const raw = String(value || '').trim();
  if (!raw.startsWith('/admin')) return fallback;
  if (raw.startsWith('//') || raw.includes('://') || raw.includes('\\')) return fallback;
  return raw;
}

/** قراءة الملف من الطلب وكتابته على القرص بالتدريج (من غير ما يتحمّل كله في الذاكرة). */
function receiveFile(request, kind) {
  return new Promise((resolve, reject) => {
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      reject(new Error('الطلب لازم يكون form-data'));
      return;
    }

    const maxBytes = Number(process.env.MAX_UPLOAD_MB || 512) * 1024 * 1024;
    const bb = Busboy({ headers: { 'content-type': contentType }, limits: { fileSize: maxBytes, files: 1 } });

    let fileInfo = null;
    let tooBig = false;
    let tempPath = null;
    let pendingWrite = null;
    let originalName = '';

    bb.on('file', (name, stream, info) => {
      originalName = info.filename || 'file';
      const ext = path.extname(originalName).toLowerCase();

      if (!ALLOWED[kind]?.includes(ext)) {
        stream.resume();
        reject(new Error(`نوع الملف مش مسموح (${ext || 'بدون امتداد'})`));
        return;
      }

      const stored = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}${ext}`;
      tempPath = path.join(uploadDir(), `${stored}.part`);
      const target = path.join(uploadDir(), stored);
      const write = fs.createWriteStream(tempPath, { mode: 0o600 });
      pendingWrite = write;

      let size = 0;
      stream.on('data', (chunk) => {
        size += chunk.length;
      });
      stream.on('limit', () => {
        tooBig = true;
      });

      stream.pipe(write);

      write.on('close', () => {
        try {
          if (tooBig) {
            fs.rmSync(tempPath, { force: true });
            stream.resume();
            reject(new Error('الملف أكبر من الحد المسموح'));
            return;
          }
          fs.renameSync(tempPath, target);
          fileInfo = { stored, size, originalName };
        } catch (error) {
          try {
            fs.rmSync(tempPath, { force: true });
          } catch {
            /* ignore */
          }
          reject(new Error(`فشل حفظ الملف: ${error.code || error.message}`));
        }
      });

      write.on('error', reject);
    });

    bb.on('error', reject);
    bb.on('finish', () => {
      // لازم نستنى قفل ملف الكتابة فعلاً: finish معناها إن القراءة خلصت مش إن الملف اتقفل
      const finishUp = () => {
        if (!fileInfo) {
          reject(new Error('مفيش ملف في الطلب'));
          return;
        }
        resolve(fileInfo);
      };
      if (pendingWrite && !pendingWrite.closed) pendingWrite.once('close', finishUp);
      else finishUp();
    });

    Readable.fromWeb(request.body).pipe(bb);
  });
}

export async function POST(request) {
  try {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return fail('مش مسموح', 403);

  const url = new URL(request.url);
  const kind = url.searchParams.get('kind') === 'material' ? 'material' : 'video';
  const lessonId = url.searchParams.get('lessonId') || '';
  const courseId = url.searchParams.get('courseId') || '';
  const fallback = lessonId && courseId ? `/admin/courses/${courseId}/lessons/${lessonId}` : `/admin/courses/${courseId}`;
  const back = backUrl(url.searchParams.get('back'), fallback);

  let storedFile = null;
  try {
    // فحص المعرّفات قبل استقبال الملف: مفيش فايدة نرفع 512 ميجا وبعدين نرفض
    if (kind === 'video') {
      if (!lessonId) throw new Error('الحصة مش محدد');
      const exists = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { id: true } });
      if (!exists) throw new Error('الحصة مش موجودة');
    } else {
      if (!courseId) throw new Error('الدرس مش محدد');
      const courseExists = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
      if (!courseExists) throw new Error('الدرس مش موجود');
      if (lessonId) {
        const lessonRow = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { courseId: true } });
        if (!lessonRow || lessonRow.courseId !== courseId) throw new Error('الحصة مش تابعة للدرس المحدد');
      }
    }

    const file = await receiveFile(request, kind);
    storedFile = file.stored;

    const ext = path.extname(file.originalName).toLowerCase();
    if (!verifyFileContent(path.join(uploadDir(), file.stored), ext)) {
      throw new Error('محتوى الملف مش مطابق لامتداده. ارفع ملف سليم.');
    }

    if (kind === 'video') {
      const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { videoFile: true } });

      await prisma.lesson.update({ where: { id: lessonId }, data: { videoFile: file.stored } });

      if (lesson.videoFile) {
        try {
          fs.unlinkSync(uploadPath(lesson.videoFile));
        } catch {
          /* الملف القديم مش موجود */
        }
      }
    } else {
      await prisma.material.create({
        data: {
          courseId,
          lessonId: lessonId || null,
          title: path.basename(file.originalName).replace(/\.[^.]+$/, '').replace(/[<>"]/g, '').slice(0, 120) || 'مذكرة',
          fileName: file.stored,
          fileSize: file.size,
        },
      });
    }

    const okUrl = new URL(back, url.origin);
    okUrl.searchParams.set('ok', 'تم رفع الملف');
    return Response.redirect(okUrl, 303);
  } catch (error) {
    // الملف اتكتب على القرص قبل الحفظ في القاعدة: لو أي خطوة بعدها فشلت، بيتشال
    if (storedFile) {
      try {
        fs.unlinkSync(path.join(uploadDir(), storedFile));
      } catch {
        /* الملف مش موجود أصلًا */
      }
    }
    // بنفضّي باقي جسم الطلب قبل ما نرد، وإلا الاتصال بيتقطع والمتصفح بيقول
    // «فشل الاتصال» بدل رسالة الخطأ
    try {
      await request.body?.cancel();
    } catch {
      /* الجسم خلص خلاص */
    }
    const errUrl = new URL(back, url.origin);
    errUrl.searchParams.set('err', error.message || 'فشل رفع الملف');
    return Response.redirect(errUrl, 303);
  }
  } catch (error) {
    logError({ scope: 'api/upload', message: error.message, detail: error.stack });
    return fail('حصل خطأ في الرفع. جرّب تاني.', 500);
  }
}
