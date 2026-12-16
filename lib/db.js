import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

// عميل Prisma واحد للسيرفر كله. في التطوير Next بيعيد تحميل الملفات،
// فبنحفظ العميل على globalThis عشان ما يتفتحش ألف اتصال.
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__elshehabPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__elshehabPrisma = prisma;
}

/** مسار مجلد الرفع (فيديوهات + PDF)، وبيتعمل لو مش موجود. */
export function uploadDir() {
  const dir = path.resolve(process.env.UPLOAD_DIR || path.join('..', 'elshehab-data', 'uploads'));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

/** مسار ملف مرفوع بالاسم المخزّن. بيرمي خطأ لو الاسم فيه أي حاجة غريبة. */
export function uploadPath(fileName) {
  const name = path.basename(String(fileName || ''));
  if (!name || name !== String(fileName)) {
    throw new Error('اسم ملف غير صالح');
  }
  return path.join(uploadDir(), name);
}

/** مجلد قاعدة البيانات، عشان Prisma تلاقي مكان تكتب فيه أول مرة. */
export function ensureDatabaseDir() {
  const url = String(process.env.DATABASE_URL || '');
  const match = url.match(/^file:(.+)$/);
  if (!match) return;
  const dbPath = path.resolve(process.cwd(), 'prisma', match[1]);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}
