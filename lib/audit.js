import { headers } from 'next/headers';
import { prisma } from './db';

/**
 * تسجيل عمليات الإدارة: مين عمل إيه، على إيه، وامتى.
 * مش بيرمي خطأ لو التسجيل نفسه فشل — العملية الأصلية أهم.
 */
export async function audit({ actor, action, targetType = null, targetId = null, meta = null }) {
  try {
    let ip = null;
    try {
      const h = await headers();
      ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || null;
    } catch {
      ip = null;
    }

    await prisma.auditLog.create({
      data: {
        actorId: actor?.id || null,
        actorName: actor?.name || null,
        action,
        targetType,
        targetId: targetId ? String(targetId) : null,
        meta: meta ? String(meta).slice(0, 500) : null,
        ip,
      },
    });
  } catch {
    /* السجل مش حرج */
  }
}
