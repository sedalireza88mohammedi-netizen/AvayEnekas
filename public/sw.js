/**
 * کش استاتیک سرویس‌ورکر:
 * فایل‌های هش‌دار (/assets) و تصاویر را در مرورگر نگه می‌دارد تا بازدیدهای بعدی
 * حتی روی سرور کند هم سریع باز شوند. صفحهٔ HTML و درخواست‌های /api هرگز کش نمی‌شوند
 * تا نسخهٔ جدید سایت بلافاصله دیده شود.
 */
const CACHE_NAME = "avay-static-v2";
const MAX_IMAGE_ENTRIES = 180;

function isCacheableAsset(pathname) {
  return (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/Images/") ||
    pathname.startsWith("/Products_Images/") ||
    pathname.startsWith("/media/")
  );
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_IMAGE_ENTRIES) return;
  await Promise.all(keys.slice(0, keys.length - MAX_IMAGE_ENTRIES).map((key) => cache.delete(key)));
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (!isCacheableAsset(url.pathname)) return;

  const hashedAsset = url.pathname.startsWith("/assets/");

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreVary: true });

      // فایل‌های هش‌دار Vite هرگز تغییر نمی‌کنند: اول از کش.
      if (cached && hashedAsset) return cached;

      const networkPromise = fetch(request)
        .then(async (response) => {
          if (response && response.ok) {
            await cache.put(request, response.clone());
            trimCache(cache);
          }
          return response;
        })
        .catch(() => null);

      // تصاویر: نسخهٔ کش‌شده را فوری بده و در پس‌زمینه تازه‌اش کن.
      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const fresh = await networkPromise;
      if (fresh) return fresh;
      return new Response("", { status: 504, statusText: "Offline" });
    })(),
  );
});
