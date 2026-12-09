/**
 * بعضی تصاویر صفحهٔ اصلی از پنل مدیریت روی سرور آپلود شده‌اند و حجم زیادی دارند.
 * نسخهٔ سبک‌شدهٔ همان تصاویر داخل پوشهٔ public قرار دارد؛ اگر نام فایل شناخته‌شده
 * باشد نسخهٔ محلیِ سبک را برمی‌گردانیم، وگرنه آدرس اصلی دست‌نخورده می‌ماند.
 */
const LOCAL_IMAGE_MAP = {
  "hero1.jpg": "/Images/banners/hero1.jpg",
  "hero2.jpg": "/Images/banners/hero2.jpg",
  "promo1.jpg": "/Images/banners/promo1.jpg",
};

export function optimizedImageUrl(url) {
  if (!url) return url;
  try {
    const clean = String(url).split("?")[0].split("#")[0];
    const name = clean.substring(clean.lastIndexOf("/") + 1).toLowerCase();
    return LOCAL_IMAGE_MAP[name] || url;
  } catch {
    return url;
  }
}
