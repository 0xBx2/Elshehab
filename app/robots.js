export default function robots() {
  const base = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // لوحة التحكم وصفحات الحساب مش للفهرسة
        disallow: ['/admin', '/admin/', '/dashboard', '/parent', '/redeem', '/api/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
