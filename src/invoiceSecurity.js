/**
 * ابزارهای اصالت فاکتور
 *
 * هر فاکتور یک «کد اصالت» دارد که از هش SHA-256 اطلاعات ثابت و مالی سفارش
 * (شماره، تاریخ، خریدار، اقلام، جمع‌ها، تخفیف و ارسال) ساخته می‌شود.
 * همین کد در آدرس QR فاکتور قرار می‌گیرد؛ صفحهٔ استعلام، سفارش را از بک‌اند
 * می‌خواند، هش را دوباره می‌سازد و با کد داخل لینک مقایسه می‌کند.
 *
 * نکته: فیلدهای متغیر چرخهٔ سفارش (وضعیت، وضعیت پرداخت، کد رهگیری و روش ارسال)
 * در هش نیامده‌اند تا با تغییر وضعیت سفارش، فاکتور صادرشده بی‌اعتبار نشود؛
 * این موارد در صفحهٔ استعلام به‌صورت «اطلاعات رسمی فعلی» نمایش داده می‌شوند.
 * این روش «تشخیص دست‌کاری» است؛ امضای دیجیتال قانونی نیاز به امضای سمت سرور
 * با کلید خصوصی دارد.
 */

const SIGNATURE_LENGTH = 20;
const CANONICAL_VERSION = 2;

const text = (value) => (value == null ? "" : String(value).trim());

function orderItems(order) {
  const list = Array.isArray(order?.order_items)
    ? order.order_items
    : Array.isArray(order?.line_items)
      ? order.line_items
      : [];

  return list.map((it) => {
    const quantity = Number(it.quantity) || 0;
    const price = Number(it.price) || 0;
    return {
      n: text(it.product_name || it.name || ""),
      v: text(it.variant_title || ""),
      q: quantity,
      p: price,
      s: Number(it.subtotal) || price * quantity,
    };
  });
}

/** فقط فیلدهای ثابت و مالی سفارش؛ ترتیب کلیدها همیشه یکسان است. */
export function invoiceCanonical(order) {
  const o = order || {};
  const items = orderItems(o);
  const itemsTotal = items.reduce((sum, it) => sum + it.s, 0);
  const raw = Number(o.raw_total) || itemsTotal;
  const discount = Number(o.discount_amount) || 0;
  const shipping = Number(o.shipping_cost) || 0;
  const total =
    o.total != null && o.total !== "" ? Number(o.total) || 0 : Math.max(0, raw + shipping - discount);

  return {
    v: CANONICAL_VERSION,
    code: text(o.id ?? o.code ?? ""),
    date: text(o.date || ""),
    customer: text(o.customer || ""),
    phone: text(o.phone || ""),
    email: text(o.email || ""),
    address: text(o.address || ""),
    shipping_cost: shipping,
    coupon: text(o.coupon_code || ""),
    discount,
    raw,
    total,
    items,
  };
}

export function invoiceSignatureFallback(input) {
  const source = typeof input === "string" ? input : JSON.stringify(input);
  let h1 = 0x811c9dc5;
  let h2 = 0xc2b2ae35;
  for (let i = 0; i < source.length; i += 1) {
    const c = source.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return (
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0")
  )
    .slice(0, SIGNATURE_LENGTH)
    .toUpperCase();
}

/** کد اصالت ۲۰ کاراکتری (هش SHA-256) */
export async function invoiceSignature(order) {
  const json = JSON.stringify(invoiceCanonical(order));
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return hex.slice(0, SIGNATURE_LENGTH).toUpperCase();
    }
  } catch {
    /* در بسترهای غیر امن از چک‌سام جایگزین استفاده می‌کنیم */
  }
  return invoiceSignatureFallback(json);
}

/** نمایش کد به صورت گروه‌های چهارتایی */
export function formatInvoiceSignature(sig) {
  const clean = normalizeSignatureInput(sig);
  return clean.replace(/(.{4})(?=.)/g, "$1-");
}

/** یکسان‌سازی کد واردشده توسط کاربر (حذف خط تیره/فاصله و حروف کوچک) */
export function normalizeSignatureInput(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^0-9A-F]/g, "");
}

/** تبدیل ارقام فارسی/عربی به لاتین و یکسان‌سازی شمارهٔ موبایل */
export function normalizePhoneInput(value) {
  return String(value || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d+]/g, "")
    .trim();
}

/**
 * آدرس صفحهٔ استعلام اصالت (همیشه روی دامنهٔ اصلی سایت)
 * شمارهٔ خریدار هم در آدرس قرار می‌گیرد تا با اسکن QR روی هر گوشی، استعلام
 * بدون وارد کردن دستی شماره انجام شود (شماره از قبل روی خود فاکتور چاپ شده است).
 */
export function invoiceVerifyUrl(order, sig, phone) {
  let origin = "https://avayeenekas.ir";
  if (typeof window !== "undefined" && window.location) {
    const host = window.location.hostname || "";
    if (/(^|\.)avayeenekas\.ir$/i.test(host)) {
      origin = window.location.origin;
    }
  }
  const code = encodeURIComponent(String(order?.id ?? order?.code ?? ""));
  const cleanSig = normalizeSignatureInput(sig);
  const params = new URLSearchParams();
  if (cleanSig) params.set("sig", cleanSig);
  const buyerPhone = normalizePhoneInput(phone ?? order?.phone ?? "");
  if (buyerPhone) params.set("phone", buyerPhone);
  const qs = params.toString();
  return `${origin}/VerifyInvoice/${code}${qs ? "?" + qs : ""}`;
}

/** مقایسهٔ امن دو کد اصالت */
export function signaturesMatch(a, b) {
  const x = normalizeSignatureInput(a);
  const y = normalizeSignatureInput(b);
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** خلاصهٔ فاکتور برای نمایش در صفحهٔ استعلام و پنل ادمین */
export function invoiceTotals(order) {
  const items = orderItems(order);
  const raw = Number(order?.raw_total) || items.reduce((sum, it) => sum + it.s, 0);
  const discount = Number(order?.discount_amount) || 0;
  const shipping = Number(order?.shipping_cost) || 0;
  const total =
    order?.total != null && order?.total !== ""
      ? Number(order.total) || 0
      : Math.max(0, raw + shipping - discount);
  return { items, raw, discount, shipping, total };
}
