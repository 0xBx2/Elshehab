import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prisma, uploadDir } from '@/lib/db';

/** حجم مجلد بشكل متكرر (بالبايت) + عدد الملفات. */
export function folderSize(dir) {
  let bytes = 0;
  let files = 0;
  let largest = null;
  const walk = (current) => {
    let items = [];
    try {
      items = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      const full = path.join(current, item.name);
      if (item.isDirectory()) walk(full);
      else {
        try {
          const stat = fs.statSync(full);
          bytes += stat.size;
          files += 1;
          if (!largest || stat.size > largest.size) largest = { name: item.name, size: stat.size };
        } catch {
          /* ملف اتشال في النص */
        }
      }
    }
  };
  walk(dir);
  return { bytes, files, largest };
}

function fileInfo(file) {
  try {
    const stat = fs.statSync(file);
    return { exists: true, bytes: stat.size, modifiedAt: stat.mtime };
  } catch {
    return { exists: false, bytes: 0, modifiedAt: null };
  }
}

/** كل أرقام الصحة في مكان واحد. */
export async function systemHealth() {
  const dbPath = (process.env.DATABASE_URL || '').replace(/^file:/, '');
  const resolvedDb = dbPath ? (path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), 'prisma', dbPath)) : null;
  const db = resolvedDb ? fileInfo(resolvedDb) : { exists: false, bytes: 0, modifiedAt: null };
  const wal = resolvedDb ? fileInfo(`${resolvedDb}-wal`) : { exists: false, bytes: 0 };

  const uploads = folderSize(uploadDir());
  const backupsDir = path.resolve(process.cwd(), process.env.BACKUP_DIR || 'backups');
  let backups = [];
  try {
    backups = fs.readdirSync(backupsDir)
      .filter((name) => name.endsWith('.json.gz'))
      .map((name) => ({ name, ...fileInfo(path.join(backupsDir, name)) }))
      .sort((a, b) => (b.modifiedAt?.getTime() || 0) - (a.modifiedAt?.getTime() || 0));
  } catch {
    backups = [];
  }

  const [users, students, courses, lessons, attempts, notifications, submissions, lastAudit] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'student' } }),
    prisma.course.count(),
    prisma.lesson.count(),
    prisma.attempt.count(),
    prisma.notification.count(),
    prisma.submission.count(),
    prisma.auditLog.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true, action: true } }),
  ]);

  let disk = null;
  try {
    const stat = fs.statfsSync(process.cwd());
    disk = { freeBytes: stat.bsize * stat.bavail, totalBytes: stat.bsize * stat.blocks };
  } catch {
    disk = null;
  }

  return {
    app: {
      node: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      platform: `${process.platform} ${os.arch()}`,
      memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      baseUrl: process.env.BASE_URL || '',
      emailConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
      whatsappOtp: String(process.env.WHATSAPP_OTP_ENABLED || '') === '1',
    },
    db: { path: resolvedDb, ...db, walBytes: wal.bytes },
    uploads,
    backups,
    disk,
    counts: { users, students, courses, lessons, attempts, notifications, submissions },
    lastAudit,
  };
}
