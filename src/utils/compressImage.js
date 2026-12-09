/**
 * قبل از آپلود، عکس را در مرورگر کوچک و فشرده می‌کند تا سرعت سایت پایین نیاید.
 * فقط وقتی فایل خروجی واقعاً کوچک‌تر باشد جایگزین می‌شود؛ در غیر این صورت اصل فایل برمی‌گردد.
 */
const DEFAULT_MAX_SIZE = 1600;
const DEFAULT_QUALITY = 0.82;

export async function compressImageFile(file, options = {}) {
  const { maxSize = DEFAULT_MAX_SIZE, quality = DEFAULT_QUALITY } = options;

  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
  if (!file || !file.type || !file.type.startsWith("image/")) return file;
  // svg و gif نباید دستکاری شوند (انیمیشن/وکتور)
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    if (typeof bitmap.close === "function") bitmap.close();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    // اگر WebP پشتیبانی نشود یا خروجی بزرگ‌تر شد، فایل اصلی حفظ می‌شود
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, "") + ".webp";
    return new File([blob], name, { type: "image/webp", lastModified: Date.now() });
  } catch {
    return file;
  }
}
