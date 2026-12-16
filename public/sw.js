/* عامل الخدمة: بيخزّن هيكل الموقع العام بس — مفيش صفحات خاصة ولا فيديوهات ولا ملفات مرفوعة. */
const VERSION = 'elshehab-v2';
const SHELL = ['/', '/offline', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/pdf.worker.min.mjs'];

const PRIVATE = [/^\/admin/, /^\/dashboard/, /^\/wallet/, /^\/parent/, /^\/api/, /^\/uploads/, /^\/exams\//, /^\/redeem/, /^\/confirm-email/, /^\/reset-password/, /^\/forgot-password/];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

function isPrivate(url) {
  return PRIVATE.some((re) => re.test(url.pathname));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isPrivate(url)) return; // الصفحات الخاصة بتروح للشبكة دايمًا
  if (/\.(mp4|webm|m3u8|pdf)$/i.test(url.pathname)) return; // الفيديوهات والمذكرات مش بتتخزن

  // صفحات: الشبكة الأول، ولو مفيش نت نعرض صفحة «مفيش اتصال»
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.pathname === '/') {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('/offline')))
    );
    return;
  }

  // ملفات ثابتة: من الكاش فورًا مع تحديث في الخلفية
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/img/')) {
    event.respondWith(
      caches.match(request).then((hit) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => hit);
        return hit || network;
      })
    );
  }
});
