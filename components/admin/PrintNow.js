'use client';

import { useEffect } from 'react';

export function PrintButton() {
  return (
    <button className="btn btn-primary btn-sm no-print" type="button" onClick={() => window.print()}>
      اطبع / احفظ PDF
    </button>
  );
}

export default function PrintNow({ enabled = false }) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => window.print(), 700);
    return () => clearTimeout(timer);
  }, [enabled]);

  return null;
}
