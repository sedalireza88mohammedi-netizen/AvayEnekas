import {
  LayoutDashboard, Package, Star, Images, FolderOpen, ShoppingCart, Users,
  MessagesSquare, TrendingUp, MessageSquareText, FileText, BarChart3, Settings,
  Ticket, Mail, HelpCircle, UserCog,
} from "lucide-react";

/* ============================== COLORS & CHART ============================== */

export const PIE_COLORS = ["#16181B", "#3F4247", "#6B7280", "#9CA3AF", "#C9CBCF", "#EDEEF0"];
export const CHART_INK = "#24262A";

/* ============================== STATUS LISTS ============================== */

export const ORDER_STATUSES = ["در انتظار پردازش", "در حال ارسال", "تحویل شده", "مرجوع شده", "لغو شده"];
export const PAYMENT_STATUSES = ["پرداخت شده", "در انتظار", "بازگشت وجه", "ناموفق"];
export const ARTICLE_STATUSES = ["منتشر شده", "پیش‌نویس"];

export const PRODUCT_FLAGS = [
  { key: "is_featured", label: "شگفت‌انگیز" },
  { key: "is_popular", label: "محبوب" },
  { key: "is_trending", label: "ترند" },
  { key: "is_best_seller", label: "پرفروش" },
];

export const SPECIAL_SECTIONS = [
  { key: "is_featured", sliderSection: "amazing", label: "شگفت‌انگیزها", hint: "نمایش در صفحهٔ اختصاصی شگفت‌انگیزها (جدا از اسلایدر صفحهٔ اصلی)" },
  { key: "is_popular", sliderSection: "popular", label: "محبوب‌ترین‌ها", hint: "نمایش در صفحهٔ اختصاصی محبوب‌ترین‌ها (جدا از اسلایدر صفحهٔ اصلی)" },
  { key: "is_trending", sliderSection: null, label: "ترندترین‌ها", hint: "نمایش در صفحهٔ اختصاصی ترندترین‌ها" },
  { key: "is_best_seller", sliderSection: null, label: "پرفروش‌ترین‌ها", hint: "نمایش در صفحهٔ اختصاصی پرفروش‌ترین‌ها" },
];

export const SLIDER_TABS = [
  { key: "amazing", label: "شگفت‌انگیزها", hint: "محصولاتی که در ریل «پیشنهاد شگفت‌انگیز» صفحه اصلی دیده می‌شوند." },
  { key: "popular", label: "محبوب‌ها", hint: "محصولاتی که در ریل «محبوب‌ترین‌ها» صفحه اصلی دیده می‌شوند." },
];

/* ============================== NAVIGATION ============================== */

export const NAV = [
  { key: "dashboard", label: "داشبورد", icon: LayoutDashboard },
  { key: "products", label: "محصولات", icon: Package },
  { key: "special", label: "ریل‌های شگفت‌انگیز و محبوب", icon: Star },
  { key: "events", label: "بخش‌های ویژه محصولات", icon: Star },
  { key: "sliders", label: "اسلایدر صفحه اصلی", icon: Images },
  { key: "categorySlides", label: "اسلایدر دسته‌بندی‌ها", icon: FolderOpen },
  { key: "categories", label: "دسته‌بندی‌ها", icon: FolderOpen },
  { key: "orders", label: "سفارش‌ها", icon: ShoppingCart },
  { key: "invoices", label: "فاکتورها و اصالت‌سنجی", icon: FileText },
  { key: "customers", label: "مشتریان", icon: Users },
  { key: "reviews", label: "دیدگاه‌ها", icon: MessagesSquare },
  { key: "questions", label: "پرسش‌های محصولات", icon: HelpCircle },
  { key: "coupons", label: "کوپن‌های تخفیف", icon: Ticket },
  { key: "popularSearches", label: "جستجوهای پرطرفدار", icon: TrendingUp },
  { key: "messages", label: "پیامک", icon: MessageSquareText },
  { key: "contactMessages", label: "پیام‌های تماس", icon: Mail },
  { key: "articles", label: "مقالات", icon: FileText },
  { key: "reports", label: "گزارش فروش", icon: BarChart3 },
  { key: "admins", label: "مدیران", icon: UserCog },
  { key: "settings", label: "تنظیمات", icon: Settings },
];
