'use client';

import { useEffect, useState } from 'react';
import { FileText } from '@/components/icons';

/**
 * فتح المذكرة جوه المنصة بدل ما تتحمّل على الموبايل وتفتح في تطبيق تاني.
 * بيفضل فيه زرار تحميل عادي لو الطالب عايز يحتفظ بالملف.
 */
export default function MaterialOpen({ material }) {
  const [open, setOpen] = useState(false);
  const url = material.fileName ? `/api/media/material/${material.id}` : material.externalUrl || '';

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <div className="note-row">
        <span className="note-ico">
          <FileText />
        </span>
        <span className="note-main">
          <b>{material.title}</b>
          <span>{material.fileName ? 'PDF' : 'لينك خارجي'}</span>
        </span>
        {material.fileName ? (
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen(true)}>
            اقرأ
          </button>
        ) : null}
        <a
          className="btn btn-ghost btn-sm"
          href={url || '#'}
          download={material.fileName ? material.title : undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="تحميل"
        >
          تحميل
        </a>
      </div>

      {open ? (
        <div className="reader-overlay" role="dialog" aria-modal="true" aria-label={material.title}>
          <div className="reader">
            <div className="reader-head">
              <b>{material.title}</b>
              <div className="row">
                <a className="btn btn-ghost btn-sm" href={url} target="_blank" rel="noopener noreferrer">
                  تاب جديد
                </a>
                <button className="btn btn-primary btn-sm" type="button" onClick={() => setOpen(false)}>
                  إغلاق
                </button>
              </div>
            </div>
            <div className="reader-body">
              <iframe src={url} title={material.title} />
            </div>
            <p className="reader-hint small">
              لو الملف مش ظاهر (بيحصل على بعض متصفحات الموبايل)، اضغط «تاب جديد».
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
