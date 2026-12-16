'use client';

import { useState } from 'react';
import { Upload } from '@/components/icons';

/** حقل ملف بشكل الموقع: زرار عربي + اسم الملف، بدل عناصر المتصفح الإنجليزية. */
export default function FileField({ name, accept, required = false, hint = 'مفيش ملف مختار' }) {
  const [label, setLabel] = useState('');

  return (
    <div className="file-field">
      <input
        id={`file-${name}`}
        type="file"
        name={name}
        accept={accept}
        required={required}
        onChange={(event) => setLabel(event.target.files?.[0]?.name || '')}
      />
      <label className="file-field-label" htmlFor={`file-${name}`}>
        <Upload />
        اختر صورة
      </label>
      <span className="file-field-name">{label || hint}</span>
    </div>
  );
}
