/**
 * تنظیمات متنی فاکتور که ادمین از پنل ویرایش می‌کند.
 * اطلاعات سربرگ/تماس از تنظیمات سرور (SiteSetting) خوانده می‌شود؛
 * متن‌های تشکر، ضمانت و یادداشت فوتر به‌صورت محلی در مرورگر ادمین ذخیره می‌شوند.
 */

const KEY = "avayeenekas_invoice_config_v1";

export const DEFAULT_INVOICE_CONFIG = {
  thanksTitle: "با تشکر از خرید شما",
  thanksText:
    "از اعتماد شما به فروشگاه آوای انعکاس سپاسگزاریم. امیدواریم تجربهٔ خرید لذت‌بخشی داشته باشید و صدای خوبی بسازید.",
  warrantyTitle: "ضمانت اصالت و سلامت کالا",
  warrantyText: "تمامی محصولات دارای ضمانت اصالت و سلامت کالا می‌باشند.",
  footerNote: "آوای انعکاس، همراه صدای حرفه‌ای شما",
  invoiceNote: "این فاکتور به‌صورت خودکار پس از ثبت سفارش صادر شده است.",
};

export function loadInvoiceConfig() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ...DEFAULT_INVOICE_CONFIG };
    }
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_INVOICE_CONFIG };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_INVOICE_CONFIG, ...(parsed && typeof parsed === "object" ? parsed : {}) };
  } catch {
    return { ...DEFAULT_INVOICE_CONFIG };
  }
}

export function saveInvoiceConfig(config) {
  const merged = { ...DEFAULT_INVOICE_CONFIG, ...(config || {}) };
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent("invoice-config-updated"));
    }
  } catch {
    /* اگر حافظه در دسترس نبود، فقط در همان نشست استفاده می‌شود */
  }
  return merged;
}
