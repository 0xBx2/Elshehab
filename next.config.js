// إعدادات Next.js
// السيرفر بيتشغل بـ next start على 0.0.0.0:$PORT (شوف DEPLOY.md).
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // أكشنز الفورم نصية بس — الملفات بترفع عن طريق /api/admin/upload
      bodySizeLimit: '4mb',
    },
  },

  // رؤوس أمان لكل الصفحات
  async headers() {
    const dev = process.env.NODE_ENV === 'development';
    const csp = [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      dev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
      "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
      "connect-src 'self'",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      // في الإنتاج بس: أي طلب http يتحول https قبل ما يوصل
      ...(dev ? [] : ["upgrade-insecure-requests"]),
    ].join('; ');

    // HSTS بيتفعّل لما الموقع شغال على https فعلًا، مش في التطوير
    const httpsSite = !dev && String(process.env.BASE_URL || '').startsWith('https://');

    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          ...(httpsSite ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
        ],
      },
    ];
  },
};

module.exports = nextConfig;
