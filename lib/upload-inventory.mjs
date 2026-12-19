import fs from 'node:fs';
import path from 'node:path';

/**
 * جرد كل حتة في قاعدة البيانات بتخزّن اسم ملف مرفوع في مجلد الرفع.
 * ده المصدر الوحيد للحقيقة — بيتستخدم من صفحة /admin/maintenance
 * ومن scripts/maintenance.js، عشان ما يحصلش إن واحد يعرف حاجة والتاني لأ
 * (الفرق ده هو اللي كان هيمسح صور إثبات التحويل).
 *
 *   app/api/admin/upload/route.js  → Lesson.videoFile · Material.fileName
 *   lib/actions/wallet.js          → TopupRequest.screenshot
 *   Submission.imageUrl موجود في الـschema بس مفيش كاتب ليه دلوقتي — محمي احتياطي
 */
export const FILE_SOURCES = [
  { model: 'Lesson', field: 'videoFile', writtenBy: 'app/api/admin/upload/route.js (فيديو)' },
  { model: 'Material', field: 'fileName', writtenBy: 'app/api/admin/upload/route.js (مذكرة)' },
  { model: 'TopupRequest', field: 'screenshot', writtenBy: 'lib/actions/wallet.js (إثبات التحويل)' },
  { model: 'Submission', field: 'imageUrl', writtenBy: 'مفيش كاتب حاليًا — محمي احتياطي' },
];

/** أسماء الملفات المرفوعة اللي قاعدة البيانات بتشاور عليها. */
export async function referencedFiles(prisma) {
  const names = new Set();
  const add = (value) => {
    const text = String(value || '').trim();
    if (!text) return;
    if (/^https?:\/\//i.test(text)) return; // لينك خارجي مش ملف على القرص
    names.add(path.basename(text));
  };

  const [lessons, materials, topups, submissions] = await Promise.all([
    prisma.lesson.findMany({ select: { videoFile: true } }),
    prisma.material.findMany({ select: { fileName: true } }),
    prisma.topupRequest.findMany({ select: { screenshot: true } }),
    prisma.submission.findMany({ select: { imageUrl: true } }),
  ]);
  for (const row of lessons) add(row.videoFile);
  for (const row of materials) add(row.fileName);
  for (const row of topups) add(row.screenshot);
  for (const row of submissions) add(row.imageUrl);
  return names;
}

export function humanBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} م.ب`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} ك.ب`;
  return `${bytes} بايت`;
}

/** عرض بس: مفيش أي مسح هنا خالص. المسح في scripts/maintenance.js من الطرفية. */
export async function scanUploads(prisma, dir, { minAgeHours = 24 } = {}) {
  const refs = await referencedFiles(prisma);
  if (!fs.existsSync(dir)) return { dir, total: 0, orphans: [], orphanBytes: 0, kept: 0 };
  const cutoff = Date.now() - minAgeHours * 3600 * 1000;
  const orphans = [];
  let kept = 0;
  let total = 0;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    total += 1;
    if (refs.has(name)) continue;
    if (stat.mtimeMs > cutoff) { kept += 1; continue; }
    orphans.push({ name, size: stat.size });
  }
  return { dir, total, orphans, orphanBytes: orphans.reduce((sum, o) => sum + o.size, 0), kept, minAgeHours };
}

/** حجم وعدد سطور ملفات السجلات. */
export function logStats(dir) {
  if (!fs.existsSync(dir)) return { dir, files: [] };
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (!stat.isFile()) continue;
    files.push({ name, size: stat.size, lines: fs.readFileSync(full, 'utf8').split('\n').filter(Boolean).length });
  }
  return { dir, files };
}
