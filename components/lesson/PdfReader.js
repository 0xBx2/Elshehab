'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * قارئ PDF جوه المنصة: بيرسم كل صفحة على canvas بـ pdf.js
 * (مكتبة مفتوحة المصدر، شغالة أوفلاين من غير أي خدمة خارجية).
 */
export default function PdfReader({ url, title }) {
  const hostRef = useRef(null);
  const [status, setStatus] = useState('loading');
  const [pages, setPages] = useState(0);
  const [rendered, setRendered] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let doc = null;

    const render = async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        doc = await pdfjs.getDocument({ url, withCredentials: true }).promise;
        if (cancelled) return;
        setPages(doc.numPages);

        const host = hostRef.current;
        if (!host) return;
        host.innerHTML = '';
        const containerWidth = Math.min(host.clientWidth || 800, 900);
        const ratio = Math.min(window.devicePixelRatio || 1, 2);

        for (let number = 1; number <= doc.numPages; number += 1) {
          if (cancelled) return;
          const page = await doc.getPage(number);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (containerWidth / base.width) * ratio });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.className = 'pdf-page';
          canvas.setAttribute('aria-label', `صفحة ${number}`);
          host.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          if (cancelled) return;
          setRendered(number);
        }
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    };

    render();

    return () => {
      cancelled = true;
      try {
        doc?.destroy?.();
      } catch {
        /* مش مشكلة */
      }
    };
  }, [url]);

  return (
    <div className="pdf-reader">
      {status === 'loading' ? (
        <div className="pdf-status small muted">
          بنجهّز المذكرة… {pages ? `${rendered}/${pages}` : ''}
        </div>
      ) : null}
      {status === 'error' ? (
        <div className="pdf-status">
          <p className="small">تعذّر عرض الملف هنا.</p>
          <a className="btn btn-ghost btn-sm" href={url} target="_blank" rel="noopener noreferrer">
            نزّل الملف
          </a>
        </div>
      ) : null}
      <div className="pdf-pages" ref={hostRef} aria-label={title} />
    </div>
  );
}
