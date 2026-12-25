import localFont from 'next/font/local';
import './theme.css';
import './globals.css';
import './sheet.css';
import { getSettings } from '@/lib/settings';
import { getCurrentUser } from '@/lib/auth';
import { unreadCount } from '@/lib/notify';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import ServiceWorker from '@/components/ServiceWorker';
import FlashFromQuery from '@/components/FlashFromQuery';

// بيتنفّذ قبل رسم الصفحة: بيقرا اختيار الثيم من الجهاز عشان مفيش وميض
const THEME_BOOT = `(function(){try{var t=localStorage.getItem('elshehab-theme');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t)}}catch(e){}})();`;

const bodyFont = localFont({
  variable: '--font-body',
  display: 'swap',
  fallback: ['system-ui', 'Segoe UI', 'sans-serif'],
  src: [
    { path: '../public/fonts/plex-400-arabic.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plex-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plex-400-latin-ext.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plex-500-arabic.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/plex-500-latin.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/plex-500-latin-ext.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/plex-600-arabic.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/plex-600-latin.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/plex-600-latin-ext.woff2', weight: '600', style: 'normal' },
  ],
});

const displayFont = localFont({
  variable: '--font-head',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
  src: [
    { path: '../public/fonts/cairo-800-arabic.woff2', weight: '800', style: 'normal' },
    { path: '../public/fonts/cairo-800-latin.woff2', weight: '800', style: 'normal' },
    { path: '../public/fonts/cairo-700-arabic.woff2', weight: '700', style: 'normal' },
    { path: '../public/fonts/cairo-700-latin.woff2', weight: '700', style: 'normal' },
  ],
});

const accentFont = localFont({
  variable: '--font-accent',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
  src: [
    { path: '../public/fonts/amiri-700-arabic.woff2', weight: '700', style: 'normal' },
    { path: '../public/fonts/amiri-700-latin.woff2', weight: '700', style: 'normal' },
  ],
});

const monoFont = localFont({
  variable: '--font-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'monospace'],
  src: [
    { path: '../public/fonts/mono-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/mono-500-latin.woff2', weight: '500', style: 'normal' },
  ],
});

const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

export async function generateMetadata() {
  const settings = await getSettings();
  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: `${settings.siteName} — ${settings.teacherTitle} ${settings.teacherName}`,
      template: `%s | ${settings.siteName}`,
    },
    description: settings.tagline,
    applicationName: settings.siteName,
    manifest: '/manifest.webmanifest',
    icons: {
      icon: '/img/favicon.svg',
      apple: '/icons/apple-touch-icon.png',
    },
    appleWebApp: {
      capable: true,
      title: settings.siteName,
      statusBarStyle: 'black-translucent',
    },
    formatDetection: { telephone: false },
    // تحقق Google Search Console بالوسم — شغال جنب ملف public/google8c8f52b22ee96a55.html
    verification: {
      google: 'dXtEtMo1_vLe-75ZaoXLib4R41HiBA_Jxrl74NEaLvA',
    },
    openGraph: {
      type: 'website',
      locale: 'ar_EG',
      siteName: settings.siteName,
      title: `${settings.siteName} — ${settings.teacherTitle} ${settings.teacherName}`,
      description: settings.tagline,
    },
  };
}

export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#080a11' },
    { media: '(prefers-color-scheme: light)', color: '#f7f3ea' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }) {
  const [settings, user] = await Promise.all([getSettings(), getCurrentUser()]);
  const unread = user && user.role === 'student' ? await unreadCount(user.id) : 0;

  return (
    <html
      lang="ar"
      dir="rtl"
      data-theme="dark"
      suppressHydrationWarning
      className={`${bodyFont.variable} ${displayFont.variable} ${accentFont.variable} ${monoFont.variable}`}
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <SiteHeader settings={settings} user={user} unread={unread} />
        <main className="site-main">{children}</main>
        <SiteFooter settings={settings} />
        <FlashFromQuery />
        <ServiceWorker />
      </body>
    </html>
  );
}
