// شعار المنصة — نسختين فيكتور، والاختيار من الإعدادات (logoMark):
//   spark     = نجمة/شهاب (الاسم)
//   monogram  = حروف MS
// الاتنين بيرثوا لون الثيم (var(--gold) / currentColor).

export function SparkMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false" {...rest}>
      <path
        d="M24 3.5c1.6 8.2 4.8 12.6 12.4 14.6-7.6 2-10.8 6.4-12.4 14.6-1.6-8.2-4.8-12.6-12.4-14.6C19.2 16.1 22.4 11.7 24 3.5Z"
        fill="currentColor"
      />
      <path
        d="M35.5 29.5c.8 3.9 2.3 6 5.9 7-3.6 1-5.1 3.1-5.9 7-.8-3.9-2.3-6-5.9-7 3.6-1 5.1-3.1 5.9-7Z"
        fill="currentColor"
        opacity="0.75"
      />
      <path
        d="M12 30.5c.5 2.5 1.5 3.9 3.8 4.5-2.3.6-3.3 2-3.8 4.5-.5-2.5-1.5-3.9-3.8-4.5 2.3-.6 3.3-2 3.8-4.5Z"
        fill="currentColor"
        opacity="0.5"
      />
    </svg>
  );
}

export function MonogramMark({ className = 'mark', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false" {...rest}>
      <rect x="1" y="1" width="46" height="46" rx="13" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4" />
      <path
        d="M9 33V15l7.5 10.5L24 15v18"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M38.5 18.5c-1.4-2.4-4.1-3.6-6.8-3-2.6.6-4.4 2.9-4.4 5.6 0 2.7 1.9 5 4.5 5.5 2.7.6 5.3-.7 6.7-3"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Mark({ variant = 'spark', ...props }) {
  return variant === 'monogram' ? <MonogramMark {...props} /> : <SparkMark {...props} />;
}

/** الهيدر: العلامة وبجانبها اسم المنصة — من غير أي سطر تحت العلامة. */
export function Brand({ settings, className = 'brand' }) {
  const variant = settings.logoMark === 'monogram' ? 'monogram' : 'spark';
  return (
    <a className={className} href="/" aria-label={settings.siteName}>
      <Mark variant={variant} />
      {settings.logoShowName === '0' ? null : (
        <span className="brand-text">
          <span className="brand-ar">{settings.siteName}</span>
        </span>
      )}
    </a>
  );
}
