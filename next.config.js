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
};

module.exports = nextConfig;
