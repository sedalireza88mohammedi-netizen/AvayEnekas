/** ابزارهای مشترک پنل مدیریت (بدون JSX تا قاعده‌ی Fast Refresh نقض نشود). */

export function cx(...values) {
  return values.filter(Boolean).join(" ");
}

/** قالب‌بندی مبلغ به تومان با ارقام فارسی. */
export const toman = (n) => (Number(n) || 0).toLocaleString("fa-IR") + " تومان";

/** عدد فارسی با محافظ در برابر مقادیر خالی. */
export const num = (n) => (Number(n) || 0).toLocaleString("fa-IR");

/** مرتب‌سازی عبارت‌های جستجوی پرطرفدار بر اساس ترتیب و شناسه. */
export const sortPopularSearches = (list) =>
  [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);

export const statusClass = (status) => {
  switch (status) {
    case "فعال":
    case "تحویل شده":
    case "پرداخت شده":
    case "منتشر شده":
    case "خوانده شده":
    case "تأیید شده":
      return "badge badge--success";
    case "در حال ارسال":
    case "جدید":
    case "پاسخ داده شده":
      return "badge badge--warning";
    case "در انتظار پردازش":
    case "در انتظار":
    case "پیش‌نویس":
    case "در انتظار پاسخ":
      return "badge badge--neutral";
    case "لغو شده":
    case "ناموجود":
    case "بازگشت وجه":
    case "مرجوع شده":
    case "ناموفق":
      return "badge badge--danger";
    default:
      return "badge badge--neutral";
  }
};

/** تاریخ خوانا (شمسی) از رشته‌ی ISO. */
export const faDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("fa-IR");
  } catch {
    return "—";
  }
};

/** تاریخ و ساعت خوانا از رشته‌ی ISO. */
export const faDateTime = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("fa-IR");
  } catch {
    return "—";
  }
};
