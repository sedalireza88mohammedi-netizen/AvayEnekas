/**
 * ابزارهای اصالت فاکتور
 *
 * هر فاکتور یک «کد اصالت» دارد که از هش SHA-256 داده‌های رسمی سفارش ساخته می‌شود.
 * همین کد در آدرس QR فاکتور قرار می‌گیرد؛ صفحهٔ استعلام، سفارش را از بک‌اند
 * می‌خواند، هش را دوباره می‌سازد و با کد داخل لینک مقایسه می‌کند. اگر مبلغ یا
 * اقلام فاکتور چاپ‌شده دست‌کاری شده باشد، با اطلاعات رسمی سایت نمی‌خواند.
 *
 * نکته: این روش «تشخیص دست‌کاری» است؛ امضای دیجیتال قانونی نیاز به امضای
 * سمت سرور با کلید خصوصی دارد.
 */

const SIGNATURE_LENGTH = 20;

function orderItems(order) {
  const list = Array.isArray(order?.order_items)
    ? order.order_items
    : Array.isArray(order?.line_items)
      ? order.line_items
      : [];

  return list.map((it) => ({
    n: it.product_name || it.name || "",
    v: it.variant_title || "",
    q: Number(it.quantity) || 0,
    p: Number(it.price) || 0,
    s: Number(it.subtotal) || 0,
  }));
}

/** فقط فیلدهای ثابت و قابل استعلام سفارش؛ ترتیب کلیدها همیشه یکسان است. */
export function invoiceCanonical(order) {
  const o = order || {};
  return {
    code: String(o.id || ""),
    date: String(o.date || o.created_at || ""),
    customer: String(o.customer || ""),
    phone: String(o.phone || ""),
    address: String(o.address || ""),
    status: String(o.status || ""),
    payment: String(o.payment || ""),
    shipping_method: String(o.shipping_method || ""),
    shipping_cost: Number(o.shipping_cost) || 0,
    tracking: String(o.tracking_code || ""),
    coupon: String(o.coupon_code || ""),
    discount: Number(o.discount_amount) || 0,
    raw: Number(o.raw_total) || 0,
    total: Number(o.total) || 0,
    items: orderItems(o),
  };
}

export function invoiceSignatureFallback(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0xc2b2ae35;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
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
  const text = JSON.stringify(invoiceCanonical(order));
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return hex.slice(0, SIGNATURE_LENGTH).toUpperCase();
    }
  } catch {
    /* در contexts غیر امن از چک‌سام ساده استفاده می‌کنیم */
  }
  return invoiceSignatureFallback(text);
}

/** نمایش کد به صورت گروه‌های چهارتایی */
export function formatInvoiceSignature(sig) {
  return String(sig || "")
    .toUpperCase()
    .replace(/(.{4})(?=.)/g, "$1-");
}

/** آدرس صفحهٔ استعلام اصالت (روی خود سایت) */
export function invoiceVerifyUrl(order, sig) {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://avayeenekas.ir";
  const code = encodeURIComponent(String(order?.id || ""));
  const params = new URLSearchParams();
  if (sig) params.set("sig", String(sig).toUpperCase());
  const qs = params.toString();
  return `${origin}/VerifyInvoice/${code}${qs ? "?" + qs : ""}`;
}

/** مقایسهٔ امن دو کد اصالت */
export function signaturesMatch(a, b) {
  const x = String(a || "").toUpperCase();
  const y = String(b || "").toUpperCase();
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}