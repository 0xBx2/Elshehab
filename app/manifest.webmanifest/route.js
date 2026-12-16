import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

/** مانيفست التطبيق — الاسم من إعدادات الموقع، والأيقونات من علامة MS. */
export async function GET() {
  const settings = await getSettings();
  const manifest = {
    name: `${settings.siteName} — ${settings.teacherTitle} ${settings.teacherName}`,
    short_name: settings.siteName,
    description: settings.tagline,
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#080a11',
    theme_color: '#080a11',
    categories: ['education'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };

  return new Response(JSON.stringify(manifest), {
    headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
