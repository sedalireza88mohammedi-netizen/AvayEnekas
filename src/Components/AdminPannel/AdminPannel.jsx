
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Package, ShoppingCart, Users,
  Search, Plus, Pencil, Trash2, X, ChevronDown, TrendingUp,
  DollarSign, ShoppingBag, AlertTriangle, Radio, Volume2,
  Phone, Mail, Calendar, Package2,
  Menu, Bell, ImagePlus, Video, RefreshCw, FileText, MessageSquareText, Send,
  Star, Images, PlusCircle, MinusCircle, FolderOpen, MessagesSquare,
  Layers, Check, SlidersHorizontal, Eye, EyeOff, LogOut, ShieldCheck,
} from "lucide-react";
import "./AdminPannel.css";
import { clearAuth, getAccessToken } from "../../auth";
import { sendOtpCode, verifyOtpCode } from "../../api";
import { toEnglishDigits } from "../../utils/digits";
import { compressImageFile } from "../../utils/compressImage";
import { cx, toman, num, faDate, sortPopularSearches } from "./utils";
import { Badge, Modal, Field, StatCard, FullScreenState } from "./ui";
import {
  NAV, ORDER_STATUSES, PAYMENT_STATUSES, ARTICLE_STATUSES, SPECIAL_SECTIONS,
  SLIDER_TABS, PRODUCT_FLAGS,
} from "./constants";
import {
  CATEGORY_LIST,
  faError,
  uid,
  adminLogin,
  fetchAdminMe,
  logoutAdmin,
  fetchProducts, createProduct, updateProduct, deleteProduct, updateProductSelection,
  fetchProductVariants, createProductVariant, updateProductVariant, deleteProductVariant,
  fetchOrders, updateOrderStatus, updateOrderAdmin,
  fetchCustomers, setCustomerBlocked, deleteCustomer, fetchCustomerDetail,
  fetchCustomerGlobalProfile, fetchCustomerAddressesByPhone,
  fetchPopularSearchesAdmin, createPopularSearch, updatePopularSearch, deletePopularSearch,
  fetchArticles, createArticle, updateArticle, deleteArticle,
  fetchAdminMessages, sendAdminMessage, deleteAdminMessage,
  fetchHomeSliders, createHomeSlider, updateHomeSlider, deleteHomeSlider,
  fetchCategorySlides, createCategorySlide, updateCategorySlide, deleteCategorySlide,
  fetchSectionSliders, createSectionSliderItem, updateSectionSliderItem, deleteSectionSlider,
  fetchAdminCategories, createAdminCategory, updateAdminCategory, deleteAdminCategory,
  fetchAllReviews, deleteReview, updateReview,
  fetchDashboardMetrics, fetchSiteSettings,
} from "./api";
import SiteSettings from "./tabs/SiteSettings";
import Admins from "./tabs/Admins";
import Coupons from "./tabs/Coupons";
import ContactMessages from "./tabs/ContactMessages";
import Questions from "./tabs/Questions";
import InvoiceModal from "./tabs/InvoiceModal";
import Invoices from "./tabs/Invoices";

// نمودارها فقط در تب «گزارش‌ها» لازم می‌شوند؛ جدا کردنشان باعث می‌شود
// پنل مدیریت سریع‌تر بالا بیاید (recharts حجم زیادی دارد).
const SalesChart = lazy(() => import("./ReportsCharts").then((m) => ({ default: m.SalesChart })));
const CategoryShareChart = lazy(() => import("./ReportsCharts").then((m) => ({ default: m.CategoryShareChart })));

function ChartFallback() {
  return <p className="empty-row">در حال بارگذاری نمودار…</p>;
}

/* کش سطح ماژول پنل: با برگشت به پنل از صفحه‌های دیگر، اطلاعات بلافاصله نمایش داده می‌شود
   و در پس‌زمینه تازه‌سازی می‌شود (بدون صفحهٔ انتظار تمام‌صفحه). */
let adminDataCache = null;

function genderLabel(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "male" || raw === "مرد" || raw === "آقا") return "مرد";
  if (raw === "female" || raw === "زن" || raw === "خانم") return "زن";
  return value || "ثبت نشده";
}

function AdminLoginForm({ onLoginSuccess }) {
  const [method, setMethod] = useState("password"); // password | otp
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [otpStep, setOtpStep] = useState("phone"); // phone | code
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const normalizedPhone = () => toEnglishDigits(phone).replace(/\s/g, "");

  const loadAdmin = async () => {
    const me = await fetchAdminMe();
    if (!me || !(me.is_staff || me.is_superuser)) {
      throw new Error("این حساب دسترسی مدیریت ندارد؛ با شماره مدیر وارد شوید");
    }
    return me;
  };

  const handlePasswordLogin = async (event) => {
    event.preventDefault();
    setError("");
    setInfo("");
    const value = normalizedPhone();
    if (!/^09\d{9}$/.test(value)) {
      setError("شماره موبایل مدیر را درست وارد کنید");
      return;
    }
    if (!password.trim()) {
      setError("رمز عبور را وارد کنید");
      return;
    }
    setLoading(true);
    try {
      await adminLogin(value, password);
      const me = await loadAdmin();
      onLoginSuccess(me);
    } catch (err) {
      setError(faError(err, "ورود به پنل مدیریت انجام نشد"));
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async (event) => {
    event.preventDefault();
    setError("");
    setInfo("");
    const value = normalizedPhone();
    if (!/^09\d{9}$/.test(value)) {
      setError("شماره موبایل مدیر را درست وارد کنید");
      return;
    }
    setLoading(true);
    try {
      await sendOtpCode(value);
      setPhone(value);
      setOtpStep("code");
      setInfo("کد تأیید به شماره مدیر ارسال شد");
    } catch (err) {
      setError(faError(err, "ارسال کد انجام نشد؛ کمی بعد دوباره تلاش کنید"));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    setError("");
    setInfo("");
    const cleanCode = toEnglishDigits(code).trim();
    if (!/^\d{5,6}$/.test(cleanCode)) {
      setError("کد تأیید را درست وارد کنید");
      return;
    }
    setLoading(true);
    try {
      await verifyOtpCode(phone, cleanCode);
      const me = await loadAdmin();
      onLoginSuccess(me);
    } catch (err) {
      clearAuth();
      setError(faError(err, "ورود به پنل مدیریت انجام نشد"));
    } finally {
      setLoading(false);
    }
  };

  const switchMethod = (next) => {
    setMethod(next);
    setError("");
    setInfo("");
    setOtpStep("phone");
    setCode("");
  };

  return (
    <div className="admin-login-wrapper">
      <div className="card admin-login-card">
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ display: "inline-flex", padding: 12, borderRadius: "50%", background: "rgba(255,255,255,0.06)", marginBottom: 12 }}>
            <ShieldCheck size={28} />
          </div>
          <h2 style={{ fontSize: "1.3rem", fontWeight: "bold" }}>ورود به پنل مدیریت آوای انعکاس</h2>
          <p className="muted small" style={{ marginTop: 6 }}>ورود فقط برای حساب‌های دارای دسترسی مدیریت مجاز است</p>
        </div>

        <div className="login-methods" role="tablist" aria-label="روش ورود">
          <button
            type="button"
            role="tab"
            aria-selected={method === "password"}
            className={cx("login-method", method === "password" && "is-active")}
            onClick={() => switchMethod("password")}
          >
            رمز عبور
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={method === "otp"}
            className={cx("login-method", method === "otp" && "is-active")}
            onClick={() => switchMethod("otp")}
          >
            کد پیامکی
          </button>
        </div>

        {error && <p className="form-error" style={{ marginBottom: 16 }}>{error}</p>}
        {info && <p className="form-success" style={{ marginBottom: 16 }}>{info}</p>}

        {method === "password" ? (
          <form onSubmit={handlePasswordLogin} className="stack">
            <Field label="شماره موبایل مدیر">
              <input
                type="tel"
                className="mono"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09120000000"
                autoComplete="username"
                required
              />
            </Field>
            <Field label="رمز عبور مدیر">
              <input
                type="password"
                className="mono"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="رمز عبور مدیر"
                autoComplete="current-password"
                required
              />
            </Field>
            <button type="submit" className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} disabled={loading}>
              {loading ? "در حال ورود..." : "ورود به پنل مدیریت"}
            </button>
          </form>
        ) : otpStep === "phone" ? (
          <form onSubmit={handleSendCode} className="stack">
            <Field label="شماره موبایل مدیر">
              <input
                type="tel"
                className="mono"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09120000000"
                autoComplete="username"
                required
              />
            </Field>
            <button type="submit" className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} disabled={loading}>
              {loading ? "در حال ارسال..." : "ارسال کد تأیید"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode} className="stack">
            <p className="muted small" style={{ margin: 0 }}>
              کد ارسال‌شده به <span className="mono" dir="ltr">{phone}</span> را وارد کنید.
            </p>
            <Field label="کد تأیید">
              <input
                className="mono"
                dir="ltr"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="12345"
                autoComplete="one-time-code"
                required
              />
            </Field>
            <button type="submit" className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} disabled={loading}>
              {loading ? "در حال بررسی..." : "ورود به پنل مدیریت"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => { setOtpStep("phone"); setCode(""); setError(""); setInfo(""); }}
              disabled={loading}
            >
              تغییر شماره موبایل
            </button>
          </form>
        )}

        <div style={{ textAlign: "center", marginTop: 16 }}>
          <a href="/" className="muted small" style={{ textDecoration: "none" }}>← بازگشت به صفحه اصلی فروشگاه</a>
        </div>
      </div>
    </div>
  );
}

/* ============================== DASHBOARD ============================== */

function Dashboard({ metrics, products, orders, onGo, onGoOrders }) {
  const summary = metrics?.summary || {};
  const recentOrders = metrics?.recent_orders || orders || [];
  const lowStockAlerts = metrics?.low_stock_alerts || [];
  const ordersByStatus = metrics?.orders_by_status || {};

  const totalProducts = summary.total_products ?? products.length;
  const totalCustomers = summary.total_customers ?? 0;
  const totalRevenue = summary.total_revenue ?? 0;
  const totalOrders = summary.total_orders ?? (orders || []).length;
  const pendingOrders = ordersByStatus["در انتظار پردازش"] ?? 0;
  const inventoryValue = summary.total_inventory_value ?? 0;

  const flagCount = products.filter(
    (p) => p.Empressive || p.is_popular || p.is_trending || p.is_best_seller,
  ).length;

  const stockBadge = (p) => {
    const cls = p.stock === 0 ? "badge--danger" : p.stock <= p.threshold ? "badge--warning" : "badge--success";
    const label = p.stock === 0 ? "ناموجود" : p.stock <= p.threshold ? "کم‌موجودی" : "در دسترس";
    return <span className={cx("badge", cls)}>{label}</span>;
  };

  return (
    <div className="stack">
      <div className="stats-grid">
        <StatCard icon={DollarSign} label="فروش کل" value={toman(totalRevenue)} delta="سفارش‌های پرداخت‌شده" positive level={82} onClick={() => onGoOrders && onGoOrders("همه")} />
        <StatCard icon={ShoppingCart} label="سفارش‌ها" value={num(totalOrders)} delta={`${num(pendingOrders)} در انتظار پردازش`} level={70} onClick={() => onGoOrders && onGoOrders("همه")} />
        <StatCard icon={Package} label="محصولات" value={num(totalProducts)} delta={`${num(flagCount)} ویژه/محبوب/ترند`} level={86} onClick={() => onGo("products")} />
        <StatCard icon={Users} label="مشتریان" value={num(totalCustomers)} delta="حساب فعال" level={58} onClick={() => onGo("customers")} />
        <StatCard icon={Package2} label="کم‌موجودی" value={num(summary.low_stock_count ?? 0)} delta="اقلام رو به اتمام" positive={false} level={28} onClick={() => onGo("products")} />
        <StatCard icon={MessagesSquare} label="دیدگاه‌های در انتظار" value={num(summary.pending_reviews_count ?? 0)} delta="نیازمند تأیید" level={44} onClick={() => onGo("reviews")} />
        <StatCard icon={MessageSquareText} label="پرسش‌های بی‌پاسخ" value={num(summary.unanswered_questions_count ?? 0)} delta="نیازمند پاسخ" level={36} onClick={() => onGo("questions")} />
        <StatCard icon={Mail} label="پیام‌های تماس" value={num(summary.pending_messages_count ?? 0)} delta="در انتظار پاسخ" level={30} onClick={() => onGo("contactMessages")} />
      </div>

      <div className="info-note">
        <TrendingUp size={15} aria-hidden="true" />
        <span>
          ارزش کل موجودی انبار: <strong className="mono">{toman(inventoryValue)}</strong>
          {" · "}کوپن‌های فعال: <strong className="mono">{num(summary.active_coupons_count ?? 0)}</strong>
        </span>
      </div>

      <div className="card table-card">
        <div className="table-card-header"><h2>آخرین سفارش‌ها</h2></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>شماره</th><th>مشتری</th><th>تاریخ</th><th>اقلام</th><th>مبلغ</th><th>وضعیت</th><th>پرداخت</th></tr>
            </thead>
            <tbody>
              {recentOrders.slice(0, 6).map((o) => (
                <tr key={o.id}>
                  <td className="mono bold">{o.id}</td>
                  <td>{o.customer}</td>
                  <td className="mono muted small">{o.date}</td>
                  <td className="mono">{num(o.items)}</td>
                  <td className="mono bold">{toman(o.total)}</td>
                  <td><Badge status={o.status} /></td>
                  <td><Badge status={o.payment} /></td>
                </tr>
              ))}
              {recentOrders.length === 0 && (
                <tr><td colSpan={7} className="empty-row">سفارشی ثبت نشده است</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dash-grid">
        <div className="card table-card">
          <div className="table-card-header"><h2>هشدار موجودی</h2></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>محصول</th><th>موجودی</th><th>آستانه</th></tr></thead>
              <tbody>
                {lowStockAlerts.map((p) => (
                  <tr key={p.id}>
                    <td className="bold small">{p.name}</td>
                    <td className="mono">{num(p.stock)}</td>
                    <td className="mono muted">{num(p.threshold)}</td>
                  </tr>
                ))}
                {lowStockAlerts.length === 0 && (
                  <tr><td colSpan={3} className="empty-row">همه کالاها موجودی کافی دارند</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card table-card">
          <div className="table-card-header"><h2>وضعیت کاتالوگ</h2></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>محصول</th><th>قیمت</th><th>موجودی</th><th>وضعیت</th></tr></thead>
              <tbody>
                {products.slice(0, 6).map((p) => (
                  <tr key={p.id}>
                    <td className="bold small">{p.name}</td>
                    <td className="mono small">{toman(p.price)}</td>
                    <td className="mono">{num(p.stock)}</td>
                    <td>{stockBadge(p)}</td>
                  </tr>
                ))}
                {products.length === 0 && (
                  <tr><td colSpan={4} className="empty-row">محصولی ثبت نشده است</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================== PRODUCTS ============================== */

const EMPTY_FORM = {
  name: "",
  subtitle: "",
  brand: "",
  category: CATEGORY_LIST[0],
  sku: "",
  price: "",
  discountPercent: "",
  stock: "",
  threshold: "5",
  rating: "5",
  weightGrams: "0",
  isActive: true,
  description: "",
  specifications: [],
  images: [],
  video: null,
};

const EMPTY_VARIANT = { title: "", sku: "", price_override: "", stock: "0", is_active: true };

function Products({ products, categories, onCreate, onUpdate, onDelete, onQuickRating, onToggleFlag }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("همه");
  const [flagFilter, setFlagFilter] = useState("همه");
  const [modal, setModal] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState("");
  const [flagBusy, setFlagBusy] = useState(null);

  const [variants, setVariants] = useState([]);
  const [variantForm, setVariantForm] = useState(EMPTY_VARIANT);
  const [variantBusy, setVariantBusy] = useState(false);
  const [variantError, setVariantError] = useState("");

  const categoryOptions = useMemo(() => {
    const names = new Set(CATEGORY_LIST);
    (categories || []).forEach((c) => { if (c && c.name) names.add(c.name); });
    (products || []).forEach((p) => { if (p.category) names.add(p.category); });
    return Array.from(names).sort((a, b) => a.localeCompare(b, "fa"));
  }, [categories, products]);

  const filtered = useMemo(() => products.filter((p) => {
    const term = search.trim().toLowerCase();
    const matchSearch =
      !term ||
      String(p.name || "").toLowerCase().includes(term) ||
      String(p.sku || "").toLowerCase().includes(term) ||
      String(p.brand || "").toLowerCase().includes(term);
    const matchCat = category === "همه" || p.category === category;
    const matchFlag = flagFilter === "همه" || Boolean(p[flagFilter]);
    return matchSearch && matchCat && matchFlag;
  }), [products, search, category, flagFilter]);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, category: categoryOptions[0] || CATEGORY_LIST[0] });
    setFormError("");
    setVariants([]);
    setVariantError("");
    setModal({ mode: "add" });
  };

  const openEdit = (p) => {
    const discountPercent =
      p.oldPrice && Number(p.oldPrice) > 0 && Number(p.price) > 0 && Number(p.oldPrice) > Number(p.price)
        ? Math.round((1 - Number(p.price) / Number(p.oldPrice)) * 100)
        : "";
    const specs = p.specifications && typeof p.specifications === "object"
      ? Object.entries(p.specifications).map(([key, value]) => ({ key, value: String(value ?? "") }))
      : [];
    setForm({
      name: p.name || "",
      subtitle: p.subtitle || "",
      brand: p.brand || "",
      category: p.category || "",
      sku: p.sku || "",
      price: p.price ?? "",
      discountPercent,
      stock: p.stock ?? 0,
      threshold: p.threshold ?? 5,
      rating: p.rating != null ? p.rating : "5",
      weightGrams: p.weight_grams ?? 0,
      isActive: p.is_active !== false,
      description: p.description || "",
      specifications: specs,
      images: (p.images || []).map((img) => ({ ...img })),
      video: p.video ? { ...p.video } : null,
    });
    setVariants(p.variants || []);
    setVariantForm(EMPTY_VARIANT);
    setVariantError("");
    setFormError("");
    setModal({ mode: "edit", product: p });
    fetchProductVariants(p.id)
      .then((rows) => setVariants(Array.isArray(rows) ? rows : []))
      .catch(() => { /* فهرست اولیه کافی است */ });
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const prepared = await Promise.all(files.map((file) => compressImageFile(file)));
    const newImages = prepared.map((file) => ({ id: uid(), url: URL.createObjectURL(file), name: file.name, file }));
    setForm((f) => ({ ...f, images: [...f.images, ...newImages] }));
    e.target.value = "";
  };

  const removeImage = (id) => setForm((f) => ({ ...f, images: f.images.filter((img) => img.id !== id) }));

  const handleVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm((f) => ({ ...f, video: { url: URL.createObjectURL(file), name: file.name, file } }));
    e.target.value = "";
  };

  const removeVideo = () => setForm((f) => ({ ...f, video: null }));

  const addSpecRow = () => setForm((f) => ({ ...f, specifications: [...f.specifications, { key: "", value: "" }] }));
  const updateSpecRow = (index, field, value) =>
    setForm((f) => ({
      ...f,
      specifications: f.specifications.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    }));
  const removeSpecRow = (index) =>
    setForm((f) => ({ ...f, specifications: f.specifications.filter((_, i) => i !== index) }));

  const submit = async () => {
    if (!form.name.trim() || !form.sku.trim() || !form.category.trim()) {
      setFormError("نام، دسته‌بندی و کد کالا الزامی هستند");
      return;
    }
    if (!form.price || Number(form.price) <= 0) {
      setFormError("قیمت محصول باید بزرگ‌تر از صفر باشد");
      return;
    }

    const specifications = {};
    form.specifications.forEach((row) => {
      const key = String(row.key || "").trim();
      if (key) specifications[key] = String(row.value || "").trim();
    });

    setSubmitting(true);
    setFormError("");
    const payload = {
      name: form.name.trim(),
      subtitle: form.subtitle.trim(),
      brand: form.brand.trim(),
      category: form.category.trim(),
      sku: form.sku.trim(),
      price: form.price,
      discountPercent: form.discountPercent,
      stock: form.stock,
      threshold: form.threshold,
      rating: form.rating,
      weightGrams: form.weightGrams,
      isActive: form.isActive,
      description: form.description,
      specifications,
      imageFiles: form.images.filter((img) => img.file).map((img) => img.file),
      keepImageUrls: form.images.filter((img) => !img.file).map((img) => img.url),
      videoFile: form.video && form.video.file ? form.video.file : null,
      keepVideoUrl: form.video && !form.video.file ? form.video.url : null,
    };
    try {
      if (modal.mode === "add") {
        await onCreate(payload);
      } else {
        await onUpdate(modal.product.id, payload);
      }
      setModal(null);
    } catch (err) {
      setFormError(faError(err, "ذخیره‌سازی با خطا مواجه شد"));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(deleteId);
      setDeleteId(null);
    } catch (err) {
      setFormError(faError(err, "حذف با خطا مواجه شد"));
    } finally {
      setDeleting(false);
    }
  };

  const quickToggleFlag = async (product, flag) => {
    setFlagBusy(product.id + flag);
    try {
      await onToggleFlag(product, flag, !product[flag]);
    } catch (err) {
      setFormError(faError(err, "تغییر وضعیت محصول ناموفق بود"));
    } finally {
      setFlagBusy(null);
    }
  };

  const addVariant = async () => {
    if (!modal || modal.mode !== "edit") return;
    if (!variantForm.title.trim()) {
      setVariantError("عنوان تنوع (مثلاً رنگ یا مدل) الزامی است");
      return;
    }
    setVariantBusy(true);
    setVariantError("");
    try {
      const created = await createProductVariant(modal.product.id, {
        title: variantForm.title.trim(),
        sku: variantForm.sku.trim(),
        price_override: variantForm.price_override === "" ? null : variantForm.price_override,
        stock: variantForm.stock || 0,
        is_active: variantForm.is_active,
      });
      setVariants((prev) => [...prev, created]);
      setVariantForm(EMPTY_VARIANT);
    } catch (err) {
      setVariantError(faError(err, "افزودن تنوع ناموفق بود"));
    } finally {
      setVariantBusy(false);
    }
  };

  const removeVariant = async (variant) => {
    setVariantBusy(true);
    setVariantError("");
    try {
      await deleteProductVariant(variant.id);
      setVariants((prev) => prev.filter((row) => row.id !== variant.id));
    } catch (err) {
      setVariantError(faError(err, "حذف تنوع ناموفق بود"));
    } finally {
      setVariantBusy(false);
    }
  };

  const toggleVariant = async (variant) => {
    setVariantBusy(true);
    setVariantError("");
    try {
      const updated = await updateProductVariant(variant.id, { is_active: !variant.is_active });
      setVariants((prev) => prev.map((row) => (row.id === variant.id ? updated : row)));
    } catch (err) {
      setVariantError(faError(err, "تغییر وضعیت تنوع ناموفق بود"));
    } finally {
      setVariantBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
          <div className="search-box">
            <Search size={16} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی نام، کد کالا یا برند..." />
          </div>
          <div className="select-box">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option>همه</option>
              {categoryOptions.map((c) => <option key={c}>{c}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
          <div className="select-box">
            <select value={flagFilter} onChange={(e) => setFlagFilter(e.target.value)}>
              <option value="همه">همه محصولات</option>
              {PRODUCT_FLAGS.map((flag) => <option key={flag.key} value={flag.key}>{flag.label}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
        </div>
        <button type="button" onClick={openAdd} className="btn btn-primary">
          <Plus size={16} aria-hidden="true" /> افزودن محصول
        </button>
      </div>

      {formError && !modal && <p className="form-error">{formError}</p>}

      <div className="card table-card">
        <div className="table-card-header">
          <h2>محصولات ({num(filtered.length)})</h2>
          <span className="muted small">برای نمایش/پنهان‌سازی در بخش‌های ویژه روی برچسب‌ها بزنید.</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>محصول</th><th>قیمت</th><th>موجودی</th><th>امتیاز</th><th>بخش‌های ویژه</th><th>وضعیت</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="product-cell">
                      {p.images && p.images.length > 0 ? (
                        <img src={p.images[0].url} alt="" className="table-thumb" />
                      ) : (
                        <div className="table-thumb table-thumb--empty"><Package size={14} /></div>
                      )}
                      <div className="product-cell-body">
                        <p className="bold">{p.name}</p>
                        <p className="muted small">
                          {p.category}
                          <span className="mono"> · {p.sku}</span>
                          {p.brand ? " · " + p.brand : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="mono bold">
                    {toman(p.price)}
                    {p.discount > 0 && <span className="badge badge--danger" style={{ marginInlineStart: 6 }}>{num(p.discount)}٪</span>}
                  </td>
                  <td>
                    <span
                      className={cx(
                        "mono",
                        p.stock === 0 && "text-danger",
                        p.stock > 0 && p.stock <= p.threshold && "text-warning"
                      )}
                    >
                      {num(p.stock)}
                    </span>
                  </td>
                  <td>
                    <div className="rating-stepper rating-stepper--mini">
                      <button type="button" onClick={() => onQuickRating(p, -0.5)} aria-label={"کاهش امتیاز " + p.name}>
                        <MinusCircle size={14} aria-hidden="true" />
                      </button>
                      <span className="mono bold">{Number(p.rating).toLocaleString('fa-IR', { maximumFractionDigits: 1 })}</span>
                      <button type="button" onClick={() => onQuickRating(p, +0.5)} aria-label={"افزایش امتیاز " + p.name}>
                        <PlusCircle size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                  <td>
                    <div className="flag-toggles">
                      {PRODUCT_FLAGS.map((flag) => {
                        const active = Boolean(p[flag.key]);
                        return (
                          <button
                            key={flag.key}
                            type="button"
                            className={cx("flag-chip", active && "is-active")}
                            disabled={flagBusy === p.id + flag.key}
                            onClick={() => quickToggleFlag(p, flag.key)}
                            title={active ? "حذف از " + flag.label : "افزودن به " + flag.label}
                            aria-pressed={active}
                          >
                            {flag.label}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td>
                    <span className={cx("badge", p.is_active === false ? "badge--danger" : "badge--success")}>
                      {p.is_active === false ? "غیرفعال" : "فعال"}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" onClick={() => openEdit(p)} className="icon-btn" aria-label={"ویرایش " + p.name}>
                        <Pencil size={14} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => setDeleteId(p.id)} className="icon-btn icon-btn--danger" aria-label={"حذف " + p.name}>
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={7} className="empty-row">محصولی با این مشخصات پیدا نشد</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title={modal.mode === "add" ? "افزودن محصول جدید" : "ویرایش محصول"} onClose={() => !submitting && setModal(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}

          <Field label="نام محصول">
            <input disabled={submitting} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثلاً اسپیکر مانیتورینگ استودیویی" />
          </Field>
          <div className="field-grid">
            <Field label="زیرعنوان / نام لاتین">
              <input disabled={submitting} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder="مثلاً Yamaha HS5" />
            </Field>
            <Field label="برند">
              <input disabled={submitting} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="مثلاً Yamaha" />
            </Field>
          </div>
          <div className="field-grid">
            <Field label="دسته‌بندی">
              <input
                list="admin-category-options"
                disabled={submitting}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="انتخاب یا نام جدید"
              />
              <datalist id="admin-category-options">
                {categoryOptions.map((c) => <option key={c} value={c} />)}
              </datalist>
            </Field>
            <Field label="کد کالا (SKU)">
              <input disabled={submitting} className="mono" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="SPK-1010" />
            </Field>
          </div>
          <div className="field-grid">
            <Field label="قیمت فروش (تومان)">
              <input disabled={submitting} type="number" className="mono" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </Field>
            <Field label="درصد تخفیف (اختیاری)">
              <input disabled={submitting} type="number" min="0" max="99" className="mono" value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: e.target.value })} placeholder="۰ تا ۹۹" />
            </Field>
          </div>
          {(() => {
            const pct = Math.max(0, Math.min(99, Number(form.discountPercent) || 0));
            const priceNow = Number(form.price) || 0;
            if (pct > 0 && priceNow > 0) {
              const original = Math.round(priceNow / (1 - pct / 100));
              const saved = original - priceNow;
              return (
                <div className="discount-preview">
                  <span>قیمت اصلی: <b>{toman(original)}</b></span>
                  <span>هزینه تخفیف: <b className="text-danger">{toman(saved)}</b></span>
                </div>
              );
            }
            return null;
          })()}
          <div className="field-grid">
            <Field label="موجودی">
              <input disabled={submitting} type="number" className="mono" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
            </Field>
            <Field label="حد هشدار موجودی کم">
              <input disabled={submitting} type="number" className="mono" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} />
            </Field>
          </div>

          <div className="field-grid">
            <Field label="وزن (گرم)">
              <input disabled={submitting} type="number" min="0" className="mono" value={form.weightGrams} onChange={(e) => setForm({ ...form, weightGrams: e.target.value })} />
            </Field>
            <Field label="وضعیت نمایش در فروشگاه">
              <label className="radio-label">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  disabled={submitting}
                />
                محصول فعال باشد
              </label>
            </Field>
          </div>

          <Field label="امتیاز محصول (۰ تا ۵)">
            <div className="rating-stepper">
              <button type="button" disabled={submitting} onClick={() => setForm((f) => ({ ...f, rating: Math.max(0, (Number(f.rating) || 0) - 0.5) }))} aria-label="کاهش امتیاز">
                <MinusCircle size={16} aria-hidden="true" />
              </button>
              <span className="rating-stepper-value mono">
                {Number(form.rating || 0).toLocaleString('fa-IR', { maximumFractionDigits: 1 })}
              </span>
              <button type="button" disabled={submitting} onClick={() => setForm((f) => ({ ...f, rating: Math.min(5, (Number(f.rating) || 0) + 0.5) }))} aria-label="افزایش امتیاز">
                <PlusCircle size={16} aria-hidden="true" />
              </button>
            </div>
          </Field>

          <Field label="توضیحات محصول">
            <textarea
              rows={6}
              disabled={submitting}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="مشخصات فنی، ویژگی‌ها و توضیح کامل محصول..."
            />
            <p className="muted small" style={{ textAlign: "left", marginTop: 4 }}>{num(form.description.length)} کاراکتر</p>
          </Field>

          <Field label={"مشخصات فنی (کلید / مقدار)" + (form.specifications.length ? " (" + num(form.specifications.length) + ")" : "")}>
            <div className="spec-rows">
              {form.specifications.map((row, index) => (
                <div key={index} className="spec-row">
                  <input
                    disabled={submitting}
                    value={row.key}
                    onChange={(e) => updateSpecRow(index, "key", e.target.value)}
                    placeholder="مثلاً توان"
                  />
                  <input
                    disabled={submitting}
                    value={row.value}
                    onChange={(e) => updateSpecRow(index, "value", e.target.value)}
                    placeholder="مثلاً ۱۰۰ وات"
                  />
                  <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeSpecRow(index)} disabled={submitting} aria-label="حذف مشخصه">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-ghost btn--sm" onClick={addSpecRow} disabled={submitting}>
                <Plus size={14} /> افزودن مشخصه
              </button>
            </div>
          </Field>

          <Field label={"تصاویر محصول" + (form.images.length ? " (" + num(form.images.length) + ")" : "")}>
            <label className="upload-box">
              <ImagePlus size={17} aria-hidden="true" />
              <span>افزودن عکس — انتخاب چند فایل هم‌زمان مجاز است</span>
              <input type="file" accept="image/*" multiple disabled={submitting} onChange={handleImageUpload} hidden />
            </label>
            {form.images.length > 0 && (
              <div className="image-grid">
                {form.images.map((img) => (
                  <div key={img.id} className="image-thumb">
                    <img src={img.url} alt="" />
                    <button type="button" onClick={() => removeImage(img.id)} className="image-thumb-remove" aria-label="حذف تصویر">
                      <X size={12} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Field>

          <Field label="ویدئوی معرفی محصول">
            {!form.video ? (
              <label className="upload-box">
                <Video size={17} aria-hidden="true" />
                <span>افزودن ویدئوی توضیحات محصول</span>
                <input type="file" accept="video/*" disabled={submitting} onChange={handleVideoUpload} hidden />
              </label>
            ) : (
              <div className="video-preview">
                <video src={form.video.url} controls />
                <div className="video-preview-footer">
                  <span className="mono small muted">{form.video.name}</span>
                  <button type="button" onClick={removeVideo} disabled={submitting} className="link-btn">حذف ویدئو</button>
                </div>
              </div>
            )}
          </Field>

          {modal.mode === "edit" && (
            <Field label={"تنوع‌های محصول (رنگ/مدل)" + (variants.length ? " (" + num(variants.length) + ")" : "")}>
              <div className="stack" style={{ gap: 8 }}>
                {variants.map((variant) => (
                  <div key={variant.id} className="variant-row">
                    <div className="variant-body">
                      <p className="bold small">{variant.title}</p>
                      <p className="mono muted small" dir="ltr">{variant.sku} · {toman(variant.price)} · موجودی {num(variant.stock)}</p>
                    </div>
                    <button
                      type="button"
                      className={cx("badge", variant.is_active ? "badge--success" : "badge--neutral")}
                      onClick={() => toggleVariant(variant)}
                      disabled={variantBusy}
                      title="تغییر وضعیت"
                    >
                      {variant.is_active ? "فعال" : "غیرفعال"}
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => removeVariant(variant)}
                      disabled={variantBusy}
                      aria-label={"حذف تنوع " + variant.title}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {variants.length === 0 && <p className="muted small">هنوز تنوعی ثبت نشده است.</p>}

                {variantError && <p className="form-error" style={{ margin: 0 }}>{variantError}</p>}

                <div className="variant-add">
                  <input
                    className="mono"
                    value={variantForm.title}
                    onChange={(e) => setVariantForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="عنوان تنوع (مثلاً مشکی)"
                    disabled={variantBusy}
                  />
                  <input
                    className="mono"
                    dir="ltr"
                    value={variantForm.sku}
                    onChange={(e) => setVariantForm((f) => ({ ...f, sku: e.target.value }))}
                    placeholder="SKU (اختیاری)"
                    disabled={variantBusy}
                  />
                  <input
                    type="number"
                    className="mono"
                    value={variantForm.price_override}
                    onChange={(e) => setVariantForm((f) => ({ ...f, price_override: e.target.value }))}
                    placeholder="قیمت (اختیاری)"
                    disabled={variantBusy}
                  />
                  <input
                    type="number"
                    className="mono"
                    value={variantForm.stock}
                    onChange={(e) => setVariantForm((f) => ({ ...f, stock: e.target.value }))}
                    placeholder="موجودی"
                    disabled={variantBusy}
                  />
                  <button type="button" className="btn btn-primary btn--sm" onClick={addVariant} disabled={variantBusy}>
                    <Plus size={14} /> افزودن
                  </button>
                </div>
              </div>
            </Field>
          )}

          <div className="modal-actions">
            <button type="button" onClick={submit} disabled={submitting} className="btn btn-primary btn-block">
              {submitting ? "در حال ذخیره..." : modal.mode === "add" ? "افزودن محصول" : "ذخیره تغییرات"}
            </button>
            <button type="button" onClick={() => setModal(null)} disabled={submitting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}

      {deleteId && (
        <Modal title="حذف محصول" onClose={() => !deleting && setDeleteId(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}
          <p className="muted" style={{ marginBottom: 24 }}>آیا از حذف این محصول مطمئن هستید؟ این عملیات قابل بازگشت نیست.</p>
          <div className="modal-actions">
            <button type="button" onClick={confirmDelete} disabled={deleting} className="btn btn-danger btn-block">
              {deleting ? "در حال حذف..." : "حذف محصول"}
            </button>
            <button type="button" onClick={() => setDeleteId(null)} disabled={deleting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ============================== HOME SLIDERS ============================== */

const EMPTY_SLIDER = { title: "", link: "", order: 0, active: true, imageFile: null, imagePreview: null };

function HomeSliders({ sliders, onCreate, onUpdate, onDelete }) {
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_SLIDER);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toggleId, setToggleId] = useState(null);

  const openAdd = () => { setForm({ ...EMPTY_SLIDER }); setFormError(""); setModal({ mode: "add" }); };
  const openEdit = (s) => {
    setForm({ title: s.title, link: s.link || "", order: s.order ?? 0, active: s.active, imageFile: null, imagePreview: null });
    setFormError("");
    setModal({ mode: "edit", slider: s });
  };

  const handleImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setForm((f) => ({ ...f, imageFile: compressed, imagePreview: URL.createObjectURL(compressed) }));
    e.target.value = "";
  };

  const submit = async () => {
    if (modal.mode === "add" && !form.imageFile) { setFormError("انتخاب عکس اسلایدر الزامی است"); return; }
    setSubmitting(true);
    setFormError("");
    const payload = {
      title: form.title,
      link: form.link,
      order: Number(form.order) || 0,
      active: form.active,
      imageFile: form.imageFile,
    };
    try {
      if (modal.mode === "add") await onCreate(payload);
      else await onUpdate(modal.slider.id, payload);
      setModal(null);
    } catch (err) {
      setFormError(faError(err, "ذخیره اسلایدر با خطا مواجه شد"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (s) => {
    setToggleId(s.id);
    try {
      await onUpdate(s.id, { title: s.title, link: s.link || "", order: s.order ?? 0, active: !s.active });
    } catch (err) {
      setFormError(faError(err, "بروزرسانی اسلایدر با خطا مواجه شد"));
    } finally {
      setToggleId(null);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(deleteId);
      setDeleteId(null);
    } catch (err) {
      setFormError(faError(err, "حذف اسلایدر با خطا مواجه شد"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="toolbar-hint">این اسلایدرها در ابتدای صفحه اصلی نمایش داده می‌شوند.</p>
        <button type="button" onClick={openAdd} className="btn btn-primary">
          <Plus size={16} aria-hidden="true" /> افزودن اسلایدر
        </button>
      </div>

      {formError && <div className="inline-error"><span>{formError}</span></div>}

      {sliders.length === 0 ? (
        <div className="card empty-panel">
          <Images size={40} className="muted" />
          <p className="muted">هنوز اسلایدی اضافه نشده است. با دکمه «افزودن اسلایدر» شروع کنید.</p>
        </div>
      ) : (
        <div className="slider-grid">
          {sliders.map((s) => (
            <div key={s.id} className={cx("slider-card", !s.active && "is-inactive")}>
              <div className="slider-card-image">
                {s.image ? <img src={s.image} alt={s.title} /> : <Images size={28} className="muted" />}
                {!s.active && <span className="slider-card-hidden">نامرئی</span>}
              </div>
              <div className="slider-card-body">
                <p className="bold small">{s.title || "بدون عنوان"}</p>
                <p className="muted small">ترتیب: <span className="mono">{num(s.order ?? 0)}</span></p>
                {s.link && <p className="muted small slider-card-link" title={s.link}>{s.link}</p>}
                <div className="slider-card-actions">
                  <button type="button" onClick={() => toggleActive(s)} disabled={toggleId === s.id} className={cx("switch", s.active && "is-on")} aria-label={s.active ? "غیرفعال کردن اسلایدر" : "فعال کردن اسلایدر"} role="switch" aria-checked={s.active}>
                    <span className="switch-knob" />
                  </button>
                  <button type="button" onClick={() => openEdit(s)} className="icon-btn" aria-label="ویرایش اسلایدر">
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => setDeleteId(s.id)} className="icon-btn icon-btn--danger" aria-label="حذف اسلایدر">
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <Modal title={modal.mode === "add" ? "افزودن اسلایدر جدید" : "ویرایش اسلایدر"} onClose={() => !submitting && setModal(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}
          <Field label="عنوان اسلایدر">
            <input disabled={submitting} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثلاً فروشگاه تخصصی آوای انعکاس" />
          </Field>
          <Field label="لینک (اختیاری)">
            <input disabled={submitting} dir="ltr" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="/Catagoryes?category=اسپیکر" />
          </Field>
          <Field label="ترتیب نمایش (عدد کوچک‌تر، جلوتر)">
            <input disabled={submitting} type="number" className="mono" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
          </Field>
          <Field label="عکس اسلایدر">
            {form.imagePreview ? (
              <div className="slider-upload-preview">
                <img src={form.imagePreview} alt="" />
                <button type="button" onClick={() => setForm((f) => ({ ...f, imageFile: null, imagePreview: null }))} className="icon-btn icon-btn--danger" aria-label="حذف عکس جدید">
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <label className="upload-box">
                <ImagePlus size={17} aria-hidden="true" />
                <span>{modal.mode === "add" ? "انتخاب عکس اسلایدر" : "جایگزینی عکس فعلی (اختیاری)"}</span>
                <input type="file" accept="image/*" disabled={submitting} onChange={handleImage} hidden />
              </label>
            )}
          </Field>
          <Field label="نمایش در صفحه اصلی">
            <label className="check-line">
              <input type="checkbox" disabled={submitting} checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              <span>{form.active ? "فعال" : "غیرفعال"}</span>
            </label>
          </Field>
          <div className="modal-actions">
            <button type="button" onClick={submit} disabled={submitting} className="btn btn-primary btn-block">
              {submitting ? "در حال ذخیره..." : modal.mode === "add" ? "افزودن اسلایدر" : "ذخیره تغییرات"}
            </button>
            <button type="button" onClick={() => setModal(null)} disabled={submitting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}

      {deleteId && (
        <Modal title="حذف اسلایدر" onClose={() => !deleting && setDeleteId(null)}>
          <p className="muted" style={{ marginBottom: 24 }}>آیا از حذف این اسلایدر مطمئن هستید؟ این عملیات قابل بازگشت نیست.</p>
          <div className="modal-actions">
            <button type="button" onClick={confirmDelete} disabled={deleting} className="btn btn-danger btn-block">
              {deleting ? "در حال حذف..." : "حذف اسلایدر"}
            </button>
            <button type="button" onClick={() => setDeleteId(null)} disabled={deleting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ============================== CATEGORY SLIDES ============================== */

const EMPTY_CAT_SLIDE = {
  title: "", category: "", link: "", order: 0, active: true,
  imageFile: null, imagePreview: null,
};

function CategorySlides({ slides, onCreate, onUpdate, onDelete }) {
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_CAT_SLIDE);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toggleId, setToggleId] = useState(null);

  const openAdd = () => { setForm({ ...EMPTY_CAT_SLIDE }); setFormError(""); setModal({ mode: "add" }); };
  const openEdit = (s) => {
    setForm({
      title: s.title || "", category: s.category || "", link: s.link || "",
      order: s.order || 0, active: s.active, imageFile: null, imagePreview: null,
    });
    setFormError("");
    setModal({ mode: "edit", slide: s });
  };

  const handleImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setForm((f) => ({ ...f, imageFile: compressed, imagePreview: URL.createObjectURL(compressed) }));
    e.target.value = "";
  };

  const submit = async () => {
    if (!form.title.trim()) { setFormError("عنوان اسلایدر دسته‌بندی را وارد کنید"); return; }
    setSubmitting(true);
    setFormError("");
    const payload = {
      title: form.title.trim(),
      category: form.category,
      link: form.link,
      order: form.order,
      active: form.active,
      imageFile: form.imageFile,
    };
    try {
      if (modal.mode === "add") await onCreate(payload);
      else await onUpdate(modal.slide.id, payload);
      setModal(null);
    } catch (err) {
      setFormError(faError(err, "ذخیره اسلایدر دسته‌بندی با خطا مواجه شد"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (s) => {
    setToggleId(s.id);
    try {
      await onUpdate(s.id, {
        title: s.title, category: s.category || "", link: s.link || "",
        order: s.order || 0, active: !s.active,
      });
    } catch (err) {
      setFormError(faError(err, "بروزرسانی اسلایدر با خطا مواجه شد"));
    } finally {
      setToggleId(null);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(deleteId);
      setDeleteId(null);
    } catch (err) {
      setFormError(faError(err, "حذف اسلایدر با خطا مواجه شد"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="toolbar-hint">
          این کاشی‌ها جای اسلایدر خودکار دسته‌بندی‌ها در صفحه اصلی را می‌گیرند. اگر هیچ‌کدام فعال نباشند،
          دسته‌بندی‌ها به‌صورت خودکار از روی محصولات ویژه ساخته می‌شوند.
        </p>
        <button type="button" onClick={openAdd} className="btn btn-primary">
          <Plus size={16} aria-hidden="true" /> افزودن اسلایدر دسته‌بندی
        </button>
      </div>

      {formError && <div className="inline-error"><span>{formError}</span></div>}

      {slides.length === 0 ? (
        <div className="card empty-panel">
          <FolderOpen size={40} className="muted" />
          <p className="muted">هنوز اسلایدر دسته‌بندی‌ای اضافه نشده است. در حال حاضر دسته‌بندی‌ها به‌صورت خودکار نمایش داده می‌شوند.</p>
        </div>
      ) : (
        <div className="slider-grid">
          {slides.map((s) => (
            <div key={s.id} className={cx("slider-card", !s.active && "is-inactive")}>
              <div className="slider-card-image">
                {s.image ? <img src={s.image} alt={s.title} /> : <FolderOpen size={28} className="muted" />}
                {!s.active && <span className="slider-card-hidden">نامرئی</span>}
              </div>
              <div className="slider-card-body">
                <p className="bold small">{s.title || "بدون عنوان"}</p>
                {s.category && <p className="muted small">دسته: {s.category}</p>}
                {s.link && <p className="muted small slider-card-link" title={s.link}>{s.link}</p>}
                <div className="slider-card-actions">
                  <button type="button" onClick={() => toggleActive(s)} disabled={toggleId === s.id} className={cx("switch", s.active && "is-on")} aria-label={s.active ? "غیرفعال کردن" : "فعال کردن"} role="switch" aria-checked={s.active}>
                    <span className="switch-knob" />
                  </button>
                  <button type="button" onClick={() => openEdit(s)} className="icon-btn" aria-label="ویرایش اسلایدر دسته‌بندی">
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => setDeleteId(s.id)} className="icon-btn icon-btn--danger" aria-label="حذف اسلایدر دسته‌بندی">
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <Modal title={modal.mode === "add" ? "افزودن اسلایدر دسته‌بندی" : "ویرایش اسلایدر دسته‌بندی"} onClose={() => !submitting && setModal(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}
          <Field label="عنوان (روی کاشی نمایش داده می‌شود)">
            <input disabled={submitting} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثلاً اسپیکر و باند" />
          </Field>
          <div className="field-grid">
            <Field label="دسته‌بندی (اختیاری)">
              <input disabled={submitting} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="مثلاً اسپیکر" />
            </Field>
            <Field label="ترتیب نمایش">
              <input disabled={submitting} className="mono" type="number" value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) || 0 })} />
            </Field>
          </div>
          <Field label="لینک مقصد (اختیاری)">
            <input disabled={submitting} dir="ltr" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="/AllProductList?search=اسپیکر" />
          </Field>
          <Field label="تصویر کاشی (اختیاری)">
            {form.imagePreview ? (
              <div className="slider-upload-preview">
                <img src={form.imagePreview} alt="" />
                <button type="button" onClick={() => setForm((f) => ({ ...f, imageFile: null, imagePreview: null }))} className="icon-btn icon-btn--danger" aria-label="حذف عکس جدید">
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <label className="upload-box">
                <ImagePlus size={17} aria-hidden="true" />
                <span>{modal.mode === "add" ? "انتخاب تصویر" : "جایگزینی تصویر فعلی (اختیاری)"}</span>
                <input type="file" accept="image/*" disabled={submitting} onChange={handleImage} hidden />
              </label>
            )}
          </Field>
          <Field label="نمایش در صفحه اصلی">
            <label className="check-line">
              <input type="checkbox" disabled={submitting} checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              <span>{form.active ? "فعال" : "غیرفعال"}</span>
            </label>
          </Field>
          <div className="modal-actions">
            <button type="button" onClick={submit} disabled={submitting} className="btn btn-primary btn-block">
              {submitting ? "در حال ذخیره..." : modal.mode === "add" ? "افزودن" : "ذخیره تغییرات"}
            </button>
            <button type="button" onClick={() => setModal(null)} disabled={submitting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}

      {deleteId && (
        <Modal title="حذف اسلایدر دسته‌بندی" onClose={() => !deleting && setDeleteId(null)}>
          <p className="muted" style={{ marginBottom: 24 }}>آیا از حذف این اسلایدر مطمئن هستید؟ این عملیات قابل بازگشت نیست.</p>
          <div className="modal-actions">
            <button type="button" onClick={confirmDelete} disabled={deleting} className="btn btn-danger btn-block">
              {deleting ? "در حال حذف..." : "حذف اسلایدر"}
            </button>
            <button type="button" onClick={() => setDeleteId(null)} disabled={deleting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ============================== ORDERS ============================== */

function Orders({ orders, onUpdateStatus, onUpdateOrder, initialStatusFilter, settings }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || "همه");
  const [paymentFilter, setPaymentFilter] = useState("همه");
  const [detail, setDetail] = useState(null);
  const [edit, setEdit] = useState({ payment: "", tracking_code: "", shipping_method: "" });
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [invoice, setInvoice] = useState(null);

  const filtered = useMemo(() => (orders || []).filter((o) => {
    const term = search.trim().toLowerCase();
    const matchSearch =
      !term ||
      String(o.id || "").toLowerCase().includes(term) ||
      String(o.customer || "").toLowerCase().includes(term) ||
      String(o.phone || "").includes(term);
    const matchStatus = statusFilter === "همه" || o.status === statusFilter;
    const matchPayment = paymentFilter === "همه" || o.payment === paymentFilter;
    return matchSearch && matchStatus && matchPayment;
  }), [orders, search, statusFilter, paymentFilter]);

  const openDetail = (order) => {
    setDetail(order);
    setEdit({
      payment: order.payment || "در انتظار",
      tracking_code: order.tracking_code || "",
      shipping_method: order.shipping_method || "",
    });
    setError("");
    setFeedback("");
  };

  const handleUpdateStatus = async (id, status) => {
    setUpdatingStatus(true);
    setError("");
    setFeedback("");
    try {
      const updated = await onUpdateStatus(id, status);
      setDetail((prev) => (prev && prev.id === id ? { ...prev, ...(updated || {}), status } : prev));
      setFeedback("وضعیت سفارش به‌روزرسانی شد ✓");
    } catch (err) {
      setError(faError(err, "بروزرسانی وضعیت با خطا مواجه شد"));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveInfo = async () => {
    if (!detail) return;
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const updated = await onUpdateOrder(detail.id, {
        payment: edit.payment,
        tracking_code: edit.tracking_code,
        shipping_method: edit.shipping_method,
      });
      setDetail(updated);
      setFeedback("اطلاعات سفارش ذخیره شد ✓");
    } catch (err) {
      setError(faError(err, "ذخیره اطلاعات سفارش ناموفق بود"));
    } finally {
      setSaving(false);
    }
  };

  const items = detail?.order_items || [];

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
          <div className="search-box">
            <Search size={16} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی شماره سفارش، مشتری یا تلفن..." />
          </div>
          <div className="select-box">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option>همه</option>
              {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
          <div className="select-box">
            <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
              <option>همه</option>
              {PAYMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
        </div>
      </div>

      {error && !detail && <p className="form-error">{error}</p>}

      <div className="card table-card">
        <div className="table-card-header">
          <h2>سفارش‌ها ({num(filtered.length)})</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>شماره سفارش</th><th>مشتری</th><th>تاریخ</th><th>تعداد اقلام</th><th>مبلغ</th><th>پرداخت</th><th>وضعیت</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td className="mono bold">{o.id}</td>
                  <td>
                    <p>{o.customer}</p>
                    {o.phone && <p className="mono muted small" dir="ltr">{o.phone}</p>}
                  </td>
                  <td className="mono muted">{o.date}</td>
                  <td className="mono muted">{num(o.items)}</td>
                  <td className="mono bold">{toman(o.total)}</td>
                  <td><Badge status={o.payment} /></td>
                  <td><Badge status={o.status} /></td>
                  <td>
                    <button type="button" onClick={() => openDetail(o)} className="link-btn" aria-label={"مشاهده جزئیات سفارش " + o.id}>
                      مشاهده
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={8} className="empty-row">سفارشی پیدا نشد</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <Modal title={"جزئیات سفارش " + detail.id} onClose={() => !saving && setDetail(null)}>
          {error && <div className="inline-error"><span>{error}</span></div>}
          {feedback && <p className="form-success">{feedback}</p>}

          <div className="order-detail-grid">
            <div className="detail-list">
              <div className="detail-row"><span className="muted">مشتری</span><span className="bold">{detail.customer}</span></div>
              <div className="detail-row"><span className="muted">تلفن</span><span className="mono" dir="ltr">{detail.phone || "—"}</span></div>
              <div className="detail-row"><span className="muted">ایمیل</span><span className="mono small" dir="ltr">{detail.email || "—"}</span></div>
              <div className="detail-row"><span className="muted">تاریخ ثبت</span><span className="mono">{detail.date}</span></div>
              <div className="detail-row"><span className="muted">تعداد اقلام</span><span className="mono">{num(detail.items)}</span></div>
              <div className="detail-row"><span className="muted">وضعیت پرداخت</span><Badge status={detail.payment} /></div>
            </div>
            <div className="detail-list">
              <div className="detail-row"><span className="muted">آدرس</span><span className="small">{detail.address || "—"}</span></div>
              <div className="detail-row"><span className="muted">یادداشت مشتری</span><span className="small">{detail.customer_notes || "—"}</span></div>
              <div className="detail-row"><span className="muted">کد کوپن</span><span className="mono small">{detail.coupon_code || "—"}</span></div>
              <div className="detail-row"><span className="muted">تخفیف</span><span className="mono">{toman(detail.discount_amount || 0)}</span></div>
            </div>
          </div>

          <h3 className="section-title">اقلام سفارش</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>#</th><th>کالا</th><th>قیمت واحد</th><th>تعداد</th><th>جمع</th></tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={item.id || index}>
                    <td className="mono">{num(index + 1)}</td>
                    <td>
                      {item.product_name}
                      {item.variant_title ? <span className="muted small"> ({item.variant_title})</span> : null}
                    </td>
                    <td className="mono">{toman(item.price)}</td>
                    <td className="mono">{num(item.quantity)}</td>
                    <td className="mono bold">{toman(item.subtotal)}</td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={5} className="empty-row">قلمی ثبت نشده است</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="detail-list order-totals">
            <div className="detail-row"><span className="muted">جمع کالاها</span><span className="mono">{toman(detail.raw_total || 0)}</span></div>
            <div className="detail-row"><span className="muted">هزینه ارسال</span><span className="mono">{toman(detail.shipping_cost || 0)}</span></div>
            {detail.discount_amount > 0 && (
              <div className="detail-row"><span className="muted">تخفیف</span><span className="mono">- {toman(detail.discount_amount)}</span></div>
            )}
            <div className="detail-row"><span className="bold">مبلغ کل</span><span className="mono bold">{toman(detail.total || 0)}</span></div>
          </div>

          <h3 className="section-title">اطلاعات ارسال و پرداخت</h3>
          <div className="field-grid">
            <Field label="وضعیت پرداخت">
              <select value={edit.payment} onChange={(e) => setEdit((prev) => ({ ...prev, payment: e.target.value }))} disabled={saving}>
                {PAYMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </Field>
            <Field label="روش ارسال">
              <input value={edit.shipping_method} onChange={(e) => setEdit((prev) => ({ ...prev, shipping_method: e.target.value }))} disabled={saving} placeholder="پست پیشتاز" />
            </Field>
          </div>
          <Field label="کد رهگیری مرسوله">
            <input className="mono" dir="ltr" value={edit.tracking_code} onChange={(e) => setEdit((prev) => ({ ...prev, tracking_code: e.target.value }))} disabled={saving} placeholder="کد رهگیری پستی" />
          </Field>

          <Field label="بروزرسانی وضعیت سفارش">
            <div className="status-grid">
              {ORDER_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleUpdateStatus(detail.id, status)}
                  className={cx("status-btn", detail.status === status && "is-active")}
                  aria-pressed={detail.status === status}
                >
                  {status}
                </button>
              ))}
            </div>
          </Field>

          {(detail.status_history || []).length > 0 && (
            <>
              <h3 className="section-title">تاریخچه وضعیت</h3>
              <ul className="history-list">
                {(detail.status_history || []).map((row) => (
                  <li key={row.id}>
                    <span className="bold small">{row.to_status}</span>
                    {row.comment && <span className="muted small"> — {row.comment}</span>}
                    <span className="mono muted small"> {faDate(row.created_at)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-primary" onClick={handleSaveInfo} disabled={saving}>
              {saving ? <RefreshCw size={15} className="spin" /> : <Check size={15} />}
              {saving ? "در حال ذخیره..." : "ذخیره اطلاعات"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setInvoice(detail)}>
              <FileText size={15} /> مشاهده / چاپ فاکتور
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)} disabled={saving}>
              بستن
            </button>
          </div>
        </Modal>
      )}

      {invoice && (
        <InvoiceModal order={invoice} settings={settings} onClose={() => setInvoice(null)} />
      )}
    </div>
  );
}

/* ============================== CUSTOMERS ============================== */
/* مدیریت مشتریان: مسدود/رفع مسدود و حذف حساب.                            */
/* حذف، فقط حساب و داده‌های شخصی را پاک می‌کند و سوابق سفارش حفظ می‌شود.  */

function Customers({ customers, orders = [], onBlockToggle, onDelete }) {
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return customers;
    return customers.filter(
      (c) => (c.name || "").includes(q) || (c.phone || "").includes(q) || (c.email || "").includes(q),
    );
  }, [customers, search]);

  const openProfile = async (customer) => {
    setDetail(customer);
    setProfile(null);
    setProfileLoading(true);
    setError("");
    try {
      const [detailResult, globalResult] = await Promise.allSettled([
        fetchCustomerDetail(customer.id),
        fetchCustomerGlobalProfile(customer.phone),
      ]);
      const detailRaw = detailResult.status === "fulfilled" ? detailResult.value : null;
      const serverCustomer = detailRaw && detailRaw.customer ? detailRaw.customer : null;
      const globalProfile = globalResult.status === "fulfilled" ? globalResult.value : null;

      let addresses = Array.isArray(detailRaw && detailRaw.addresses) ? detailRaw.addresses : [];
      if (addresses.length === 0 && customer.phone) {
        addresses = await fetchCustomerAddressesByPhone(customer.phone);
      }

      let orderList = Array.isArray(detailRaw && detailRaw.orders) ? detailRaw.orders : [];
      if (orderList.length === 0) {
        orderList = (orders || []).filter((o) => {
          if (o.userId != null && Number(o.userId) === Number(customer.id)) return true;
          if (o.phone && customer.phone && String(o.phone) === String(customer.phone)) return true;
          return false;
        });
      }

      setProfile({
        customer: { ...customer, ...(serverCustomer || {}) },
        detail: globalProfile || {},
        addresses,
        orders: orderList,
      });
    } catch (err) {
      setError(faError(err, "دریافت جزئیات مشتری ناموفق بود"));
    } finally {
      setProfileLoading(false);
    }
  };

  const act = async (id, fn) => {
    setBusyId(id);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(faError(e, "عملیات انجام نشد؛ دوباره تلاش کنید"));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    const target = removeTarget;
    setRemoveTarget(null);
    if (!target) return;
    setDetail((d) => (d && d.id === target.id ? null : d));
    await act(target.id, () => onDelete(target));
  };

  return (
    <div className="stack">
      <div className="search-box search-box--standalone">
        <Search size={16} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی مشتری..." />
      </div>

      {error && <p className="form-error">{error}</p>}
      {customers.length === 0 && (
        <p className="empty-row">
          هنوز مشتری واقعی ثبت نشده است؛ هر حساب که با ورود شماره ساخته شود اینجا دیده می‌شود.
        </p>
      )}

      <div className="customers-grid">
        {filtered.map((c) => {
          const busy = busyId === c.id;
          return (
            <div key={c.id} className={cx("card", "customer-card", c.is_blocked && "is-blocked")}>
              <button
                type="button"
                onClick={() => openProfile(c)}
                className="customer-card-main"
                aria-label={"مشاهده پروفایل " + (c.name || c.phone)}
              >
                <div className="customer-card-top">
                  <div className="customer-avatar">{(c.name || c.phone || "ک").slice(0, 1)}</div>
                  <div className="customer-info">
                    <p className="bold">{c.name || "کاربر بدون نام"}</p>
                    <p className="mono muted small">{c.phone}</p>
                  </div>
                </div>
                <div className="customer-stats">
                  <div><p className="muted small">سفارش‌ها</p><p className="mono bold">{num(c.orders)}</p></div>
                  <div><p className="muted small">خرید کل</p><p className="mono bold small">{toman(c.spent)}</p></div>
                </div>
              </button>

              <div className="customer-card-actions">
                {c.is_blocked ? (
                  <span className="badge badge--danger">مسدود</span>
                ) : (
                  <span className="badge badge--success">فعال</span>
                )}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  disabled={busy}
                  onClick={() => act(c.id, () => onBlockToggle(c, !c.is_blocked))}
                >
                  {busy ? "..." : c.is_blocked ? "رفع مسدودی" : "مسدود کردن"}
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  disabled={busy}
                  onClick={() => setRemoveTarget(c)}
                >
                  <Trash2 size={14} /> حذف
                </button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && customers.length > 0 && (
          <p className="empty-row" style={{ gridColumn: "1/-1" }}>مشتری‌ای پیدا نشد</p>
        )}
      </div>

      {removeTarget && (
        <Modal title="حذف مشتری" onClose={() => setRemoveTarget(null)}>
          <div className="stack">
            <p className="small">
              حساب <strong>{removeTarget.name || "بدون نام"}</strong> با شماره{" "}
              <span className="mono">{removeTarget.phone}</span> برای همیشه حذف می‌شود و امکان ورود او
              (دریافت کد تأیید) بسته می‌ماند.
            </p>
            <p className="muted small">
              سوابق سفارش حذف نمی‌شود و بدون حساب مشتری باقی می‌ماند. این عمل قابل بازگشت نیست.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setRemoveTarget(null)}>
                انصراف
              </button>
              <button type="button" className="btn btn--danger" onClick={confirmDelete}>
                حذف دائمی
              </button>
            </div>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal title="پروفایل مشتری" onClose={() => setDetail(null)}>
          <div className="customer-profile-head">
            <div className="customer-avatar customer-avatar--lg">{(detail.name || detail.phone || "ک").slice(0, 1)}</div>
            <div>
              <p className="bold">{detail.name || "کاربر بدون نام"}</p>
              <p className="mono muted small">مشتری از {detail.joined}</p>
            </div>
          </div>
          <div className="detail-list">
            <div className="detail-row"><span className="muted"><Phone size={14} /> شماره تماس</span><span className="mono">{detail.phone}</span></div>
            <div className="detail-row"><span className="muted"><Mail size={14} /> ایمیل</span><span className="mono small">{detail.email}</span></div>
            <div className="detail-row"><span className="muted"><Package2 size={14} /> تعداد سفارش</span><span className="mono bold">{num(detail.orders)}</span></div>
            <div className="detail-row"><span className="muted"><DollarSign size={14} /> مجموع خرید</span><span className="mono bold">{toman(detail.spent)}</span></div>
            <div className="detail-row">
              <span className="muted"><AlertTriangle size={14} /> وضعیت حساب</span>
              <span className={detail.is_blocked ? "badge badge--danger" : "badge badge--success"}>
                {detail.is_blocked ? "مسدود — ورود با OTP بسته است" : "فعال"}
              </span>
            </div>
          </div>
          {profileLoading && <p className="muted small"><RefreshCw size={13} className="spin" /> در حال دریافت اطلاعات کامل مشتری...</p>}

          {profile && (() => {
            const info = profile.customer || detail;
            const extra = profile.detail || {};
            const fullName = extra.NameAndFamily || info.name || "ثبت نشده";
            const email = extra.Email || info.email || "ثبت نشده";
            const birthDate = extra.BirthDate || info.birth_date || "ثبت نشده";
            const nationalCode = extra.IdCard || info.national_code || "ثبت نشده";
            const gender = genderLabel(extra.gender || info.gender);
            const avatar = extra.avatar || info.avatar || "";
            const addresses = profile.addresses || [];
            const orderList = profile.orders || [];
            return (
              <>
                <h3 className="section-title">اطلاعات کامل پروفایل مشتری</h3>
                <div className="detail-list">
                  {avatar && (
                    <div className="detail-row">
                      <span className="muted">تصویر پروفایل</span>
                      <img src={avatar} alt={fullName} className="customer-avatar customer-avatar--lg" style={{ width: 48, height: 48, objectFit: "cover" }} />
                    </div>
                  )}
                  <div className="detail-row"><span className="muted"><Users size={14} /> نام و نام خانوادگی</span><span>{fullName}</span></div>
                  <div className="detail-row"><span className="muted"><Phone size={14} /> شماره تماس</span><span className="mono">{info.phone || detail.phone || "ثبت نشده"}</span></div>
                  <div className="detail-row"><span className="muted"><Mail size={14} /> ایمیل</span><span className="mono small">{email}</span></div>
                  <div className="detail-row"><span className="muted"><Calendar size={14} /> تاریخ تولد</span><span className="mono">{birthDate}</span></div>
                  <div className="detail-row"><span className="muted"><ShieldCheck size={14} /> کد ملی</span><span className="mono">{nationalCode}</span></div>
                  <div className="detail-row"><span className="muted"><Users size={14} /> جنسیت</span><span>{gender}</span></div>
                  <div className="detail-row"><span className="muted"><Package2 size={14} /> تعداد سفارش</span><span className="mono bold">{num(info.orders ?? detail.orders)}</span></div>
                  <div className="detail-row"><span className="muted"><DollarSign size={14} /> مجموع خرید</span><span className="mono bold">{toman(info.spent ?? detail.spent)}</span></div>
                  <div className="detail-row">
                    <span className="muted"><AlertTriangle size={14} /> وضعیت حساب</span>
                    <span className={(info.is_blocked ?? detail.is_blocked) ? "badge badge--danger" : "badge badge--success"}>
                      {(info.is_blocked ?? detail.is_blocked) ? "مسدود — ورود بسته است" : "فعال"}
                    </span>
                  </div>
                </div>

                <h3 className="section-title">آدرس‌های ثبت‌شده</h3>
                <div className="stack" style={{ gap: 8 }}>
                  {addresses.map((address, index) => (
                    <div key={address.id ?? index} className="variant-row">
                      <div className="variant-body">
                        <p className="bold small">
                          {address.title || "آدرس"}
                          {address.is_default ? " (پیش‌فرض)" : ""}
                          {address.recipient_name ? ` — گیرنده: ${address.recipient_name}` : ""}
                        </p>
                        {(address.province || address.city) && (
                          <p className="muted small">{address.province || ""} {address.city || ""}</p>
                        )}
                        <p className="muted small">{address.address || "—"}</p>
                        {(address.unit || address.postal_code || address.recipient_phone) && (
                          <p className="muted small">
                            {address.recipient_phone ? `تلفن گیرنده: ${address.recipient_phone}` : ""}
                            {address.unit ? ` · واحد: ${address.unit}` : ""}
                            {address.postal_code ? ` · کدپستی: ${address.postal_code}` : ""}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  {addresses.length === 0 && <p className="muted small">آدرسی ثبت نشده است.</p>}
                </div>

                <h3 className="section-title">سفارش‌های مشتری</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead><tr><th>شماره</th><th>تاریخ</th><th>مبلغ</th><th>وضعیت</th></tr></thead>
                    <tbody>
                      {orderList.slice(0, 10).map((order) => (
                        <tr key={order.id}>
                          <td className="mono bold small">{order.id}</td>
                          <td className="mono muted small">{order.date}</td>
                          <td className="mono small">{toman(order.total)}</td>
                          <td><Badge status={order.status} /></td>
                        </tr>
                      ))}
                      {orderList.length === 0 && (
                        <tr><td colSpan={4} className="empty-row">سفارشی ثبت نشده است</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busyId === detail.id}
              onClick={() =>
                act(detail.id, async () => {
                  await onBlockToggle(detail, !detail.is_blocked);
                  setDetail((d) => (d ? { ...d, is_blocked: !d.is_blocked } : d));
                })
              }
            >
              {detail.is_blocked ? "رفع مسدودی" : "مسدود کردن"}
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => { setRemoveTarget(detail); setDetail(null); }}
            >
              <Trash2 size={14} /> حذف مشتری
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ================== POPULAR SEARCHES (جستجوهای پرطرفدار) ================== */
/* ادمین خودش تعیین می‌کند چه عبارت‌هایی در جستجوی سایت پیشنهاد شوند.   */

function PopularSearches({ items, onCreate, onUpdate, onDelete }) {
  const [form, setForm] = useState({ term: "", order: 0, active: true });
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const term = form.term.trim();
    if (!term) return;
    setBusy(true);
    setError("");
    try {
      if (editId) await onUpdate(editId, { term, order: form.order, active: form.active });
      else await onCreate({ term, order: form.order, active: form.active });
      setForm({ term: "", order: form.order + 1, active: true });
      setEditId(null);
    } catch (err) {
      setError(faError(err, "ثبت عبارت انجام نشد؛ دوباره تلاش کنید"));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (item) => {
    setEditId(item.id);
    setError("");
    setForm({ term: item.term || "", order: item.order ?? 0, active: !!item.active });
  };

  const cancelEdit = () => {
    setEditId(null);
    setForm({ term: "", order: 0, active: true });
  };

  const toggleActive = async (item) => {
    setListError("");
    try {
      await onUpdate(item.id, { term: item.term, order: item.order, active: !item.active });
    } catch (err) {
      setListError(faError(err, "تغییر وضعیت انجام نشد"));
    }
  };

  const remove = async (item) => {
    setListError("");
    try {
      await onDelete(item.id);
    } catch (err) {
      setListError(faError(err, "حذف انجام نشد"));
    }
  };

  return (
    <div className="stack">
      <form className="card stack" onSubmit={submit}>
        <p className="bold">افزودن / ویرایش عبارت پیشنهادی</p>
        <p className="muted small">
          این عبارت‌ها در جعبه جستجوی سایت به‌عنوان «جستجوهای پرطرفدار» نمایش داده می‌شوند.
          اگر هیچ عبارت فعالی ثبت نشود، پایه سایت به‌صورت خودکار پرجستجوترین عبارت‌های واقعی کاربران را نشان می‌دهد.
        </p>

        <div className="field">
          <label htmlFor="ps-term">عبارت جستجو</label>
          <input
            id="ps-term"
            value={form.term}
            onChange={(e) => setForm((f) => ({ ...f, term: e.target.value }))}
            placeholder="مثلاً میکروفون Rode"
            maxLength={80}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="ps-order">ترتیب نمایش</label>
            <input
              id="ps-order"
              type="number"
              min={0}
              max={999}
              value={form.order}
              onChange={(e) => setForm((f) => ({ ...f, order: Number(e.target.value) || 0 }))}
            />
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
            />
            فعال باشد
          </label>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          {editId && (
            <button type="button" className="btn btn--ghost" onClick={cancelEdit}>
              انصراف از ویرایش
            </button>
          )}
          <button type="submit" className="btn" disabled={busy || !form.term.trim()}>
            {busy ? "..." : editId ? "ذخیره تغییرات" : "افزودن عبارت"}
          </button>
        </div>
      </form>

      {listError && <p className="form-error">{listError}</p>}

      <div className="card">
        <div className="section-head">
          <TrendingUp size={18} />
          <h2>عبارت‌های ثبت‌شده ({num(items.length)})</h2>
        </div>

        {items.length === 0 ? (
          <p className="empty-row">هنوز عبارتی ثبت نشده است.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ترتیب</th>
                  <th>عبارت</th>
                  <th>جستجوی واقعی</th>
                  <th>وضعیت</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className={cx(item.active && "is-active")}>
                    <td className="mono">{num(item.order)}</td>
                    <td>{item.term}</td>
                    <td className="mono muted">{num(item.search_count)}</td>
                    <td>
                      <span className={item.active ? "badge badge--success" : "badge badge--neutral"}>
                        {item.active ? "فعال" : "غیرفعال"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => toggleActive(item)}>
                        {item.active ? "غیرفعال کردن" : "فعال کردن"}
                      </button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => startEdit(item)}>
                        <Pencil size={14} /> ویرایش
                      </button>
                      <button type="button" className="btn btn--danger btn--sm" onClick={() => remove(item)}>
                        <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================== ARTICLES ============================== */
/* مدیریت کامل مقالات (و ویدیوهای داخل هر مقاله) که در بخش مقالات    */
/* کامپوننت Home سایت نمایش داده می‌شن.                               */


const EMPTY_ARTICLE_FORM = { title: "", excerpt: "", content: "", category: "", author: "", publishedAt: "", status: "پیش‌نویس", coverImage: null, videos: [] };

function Articles({ articles, onCreate, onUpdate, onDelete }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("همه");
  const [modal, setModal] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [form, setForm] = useState(EMPTY_ARTICLE_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState("");

  const filtered = useMemo(() => articles.filter((a) => {
    const matchSearch = a.title.includes(search) || (a.category || "").includes(search);
    const matchStatus = statusFilter === "همه" || a.status === statusFilter;
    return matchSearch && matchStatus;
  }), [articles, search, statusFilter]);

  const openAdd = () => { setForm(EMPTY_ARTICLE_FORM); setFormError(""); setModal({ mode: "add" }); };
  const openEdit = (a) => {
    setForm({
      title: a.title, excerpt: a.excerpt || "", content: a.content || "",
      category: a.category || "", author: a.author || "", publishedAt: a.publishedAt || "",
      status: a.status,
      coverImage: a.coverImage ? { ...a.coverImage } : null,
      videos: (a.videos || []).map((v) => ({ ...v })),
    });
    setFormError("");
    setModal({ mode: "edit", article: a });
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setForm((f) => ({ ...f, coverImage: { url: URL.createObjectURL(compressed), name: compressed.name, file: compressed } }));
    e.target.value = "";
  };

  const removeCover = () => setForm((f) => ({ ...f, coverImage: null }));

  const handleVideoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const newVideos = files.map((file) => ({ id: file.name + "-" + file.size + "-" + Date.now(), url: URL.createObjectURL(file), name: file.name, file }));
    setForm((f) => ({ ...f, videos: [...f.videos, ...newVideos] }));
    e.target.value = "";
  };

  const removeVideo = (id) => setForm((f) => ({ ...f, videos: f.videos.filter((v) => v.id !== id) }));

  const submit = async () => {
    if (!form.title) return;
    setSubmitting(true);
    setFormError("");
    const payload = {
      title: form.title,
      excerpt: form.excerpt,
      content: form.content,
      category: form.category,
      author: form.author,
      publishedAt: form.publishedAt,
      status: form.status,
      coverImageFile: form.coverImage && form.coverImage.file ? form.coverImage.file : null,

keepCoverImageUrl: form.coverImage && !form.coverImage.file ? form.coverImage.url : null,
      videoFiles: form.videos.filter((v) => v.file).map((v) => v.file),
      keepVideoUrls: form.videos.filter((v) => !v.file).map((v) => v.url),
    };
    try {
      if (modal.mode === "add") {
        await onCreate(payload);
      } else {
        await onUpdate(modal.article.id, payload);
      }
      setModal(null);
    } catch (err) {
      setFormError(err.message || "ذخیره‌سازی مقاله با خطا مواجه شد");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(deleteId);
      setDeleteId(null);
    } catch (err) {
      setFormError(err.message || "حذف مقاله با خطا مواجه شد");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
          <div className="search-box">
            <Search size={16} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی عنوان یا دسته‌بندی مقاله..." />
          </div>
          <div className="select-box">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option>همه</option>
              {ARTICLE_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
        </div>
        <button type="button" onClick={openAdd} className="btn btn-primary">
          <Plus size={16} aria-hidden="true" /> افزودن مقاله
        </button>
      </div>

      <div className="card table-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>تصویر</th><th>عنوان</th><th>دسته‌بندی</th><th>تاریخ</th><th>تعداد ویدیو</th><th>وضعیت</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.coverImage ? (
                      <img src={a.coverImage.url} alt="" className="table-thumb" />
                    ) : (
                      <div className="table-thumb table-thumb--empty"><FileText size={14} /></div>
                    )}
                  </td>
                  <td className="bold cell-wide">{a.title}</td>
                  <td className="muted">{a.category || "—"}</td>
                  <td className="mono muted">{a.publishedAt || "—"}</td>
                  <td className="mono muted">{num((a.videos || []).length)}</td>
                  <td><Badge status={a.status} /></td>
                  <td>
                    <div className="row-actions">
                      <button type="button" onClick={() => openEdit(a)} className="icon-btn" aria-label={"ویرایش " + a.title}>
                        <Pencil size={14} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => setDeleteId(a.id)} className="icon-btn icon-btn--danger" aria-label={"حذف " + a.title}>
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={7} className="empty-row">مقاله‌ای پیدا نشد</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title={modal.mode === "add" ? "افزودن مقاله جدید" : "ویرایش مقاله"} onClose={() => !submitting && setModal(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}

          <Field label="عنوان مقاله">


<input disabled={submitting} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثلاً چطور اسپیکر مانیتورینگ انتخاب کنیم؟" />
          </Field>
          <Field label="خلاصه مقاله">
            <textarea rows={2} disabled={submitting} value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} placeholder="یک یا دو جمله معرفی مقاله" />
          </Field>
          <Field label="متن کامل مقاله">
            <textarea rows={5} disabled={submitting} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="متن کامل مقاله..." />
          </Field>
          <div className="field-grid">
            <Field label="دسته‌بندی">
              <input disabled={submitting} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="مثلاً راهنمای خرید" />
            </Field>
            <Field label="نویسنده">
              <input disabled={submitting} value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} placeholder="نام نویسنده" />
            </Field>
          </div>
          <div className="field-grid">
            <Field label="تاریخ انتشار">
              <input disabled={submitting} className="mono" value={form.publishedAt} onChange={(e) => setForm({ ...form, publishedAt: e.target.value })} placeholder="1404/06/01" />
            </Field>
            <Field label="وضعیت انتشار">
              <select disabled={submitting} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {ARTICLE_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>

          <Field label="تصویر شاخص مقاله">
            {!form.coverImage ? (
              <label className="upload-box">
                <ImagePlus size={17} aria-hidden="true" />
                <span>افزودن تصویر شاخص</span>
                <input type="file" accept="image/*" disabled={submitting} onChange={handleCoverUpload} hidden />
              </label>
            ) : (
              <div className="image-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
                <div className="image-thumb">
                  <img src={form.coverImage.url} alt="" />
                  <button type="button" onClick={removeCover} className="image-thumb-remove" aria-label="حذف تصویر شاخص">
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </Field>

          <Field label={"ویدیوهای مقاله" + (form.videos.length ? " (" + num(form.videos.length) + ")" : "")}>
            <label className="upload-box">
              <Video size={17} aria-hidden="true" />
              <span>افزودن ویدیو — انتخاب چند فایل هم‌زمان مجاز است</span>
              <input type="file" accept="video/*" multiple disabled={submitting} onChange={handleVideoUpload} hidden />
            </label>
            {form.videos.length > 0 && (
              <div className="video-list">
                {form.videos.map((v) => (
                  <div key={v.id} className="video-preview">
                    <video src={v.url} controls />
                    <div className="video-preview-footer">
                      <span className="mono small muted">{v.name}</span>
                      <button type="button" onClick={() => removeVideo(v.id)} disabled={submitting} className="link-btn">حذف ویدیو</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Field>

          <div className="modal-actions">
            <button type="button" onClick={submit} disabled={submitting} className="btn btn-primary btn-block">


{submitting ? "در حال ذخیره..." : modal.mode === "add" ? "افزودن مقاله" : "ذخیره تغییرات"}
            </button>
            <button type="button" onClick={() => setModal(null)} disabled={submitting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}

      {deleteId && (
        <Modal title="حذف مقاله" onClose={() => !deleting && setDeleteId(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}
          <p className="muted" style={{ marginBottom: 24 }}>آیا از حذف این مقاله مطمئن هستید؟ این عملیات قابل بازگشت نیست.</p>
          <div className="modal-actions">
            <button type="button" onClick={confirmDelete} disabled={deleting} className="btn btn-danger btn-block">
              {deleting ? "در حال حذف..." : "حذف مقاله"}
            </button>
            <button type="button" onClick={() => setDeleteId(null)} disabled={deleting} className="btn btn-secondary">انصراف</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ====================== SECTION SLIDERS (عضویت محصول در ریل بخش‌ها) ====================== */

function SectionSliders({ sliders, products, onAdd, onUpdate, onDelete }) {
  const [activeKey, setActiveKey] = useState(SLIDER_TABS[0].key);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState(null);
  const [actionError, setActionError] = useState("");

  const active = SLIDER_TABS.find((s) => s.key === activeKey) || SLIDER_TABS[0];

  const members = useMemo(
    () =>
      [...(sliders || [])]
        .filter((s) => s.section === active.key)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id),
    [sliders, active.key],
  );

  const memberIds = useMemo(() => new Set(members.map((m) => m.product?.id)), [members]);
  const candidates = useMemo(
    () => products.filter((p) => !memberIds.has(p.id) && matchesProduct(p, search)),
    [products, memberIds, search],
  );

  const run = async (key, action) => {
    setPending(key);
    setActionError("");
    try {
      await action();
    } catch (err) {
      /* خطا حتماً به ادمین نشان داده شود تا کلیک بیاثر به نظر نرسد */
      setActionError(faError(err, "عملیات انجام نشد؛ اتصال یا دسترسی مدیر را بررسی کنید"));
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="stack">
      <div className="info-note">
        <SlidersHorizontal size={15} aria-hidden="true" />
        <span>
          محصولاتی که اینجا اضافه می‌کنید فقط در ریل مربوطه در صفحه اصلی نمایش داده می‌شوند. این لیست کاملاً از بخش‌های ویژه جداست؛ حذف محصول از اینجا آن را از بخش ویژه‌اش حذف نمی‌کند و یک محصول می‌تواند در هر دو ریل باشد.
        </span>
      </div>

      {actionError && <p className="form-error">{actionError}</p>}

      <div className="special-tabs" role="tablist" aria-label="ریل‌های صفحه اصلی">
        {SLIDER_TABS.map((s) => {
          const count = (sliders || []).filter((item) => item.section === s.key).length;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={s.key === active.key}
              className={cx("special-tab", s.key === active.key && "is-active")}
              onClick={() => setActiveKey(s.key)}
            >
              <span className="special-tab-label">{s.label}</span>
              <span className="special-tab-count">{num(count)}</span>
            </button>
          );
        })}
      </div>

      <div className="special-head">
        <h2>{active.label}</h2>
        <span className="muted">{active.hint}</span>
      </div>

      <div className="card table-card">
        <div className="table-card-header"><h2>محصولات این ریل</h2></div>
        <div className="special-grid">
          {members.map((item) => {
            const product = item.product;
            if (!product) return null;
            return (
              <div key={item.id} className={cx("special-chip", !item.active && "is-muted")}>
                {product.images && product.images.length > 0 ? (
                  <img src={product.images[0].url} alt="" className="special-chip-thumb" />
                ) : (
                  <div className="special-chip-thumb special-chip-thumb--empty"><Package size={14} /></div>
                )}
                <div className="special-chip-body">
                  <span className="special-chip-name" title={product.name}>{product.name}</span>
                  <span className="special-chip-meta muted">
                    {product.category} · {product.sku}
                    {!item.active ? " · پنهان" : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className="special-chip-remove"
                  disabled={pending === item.id}
                  title={item.active ? "پنهان کردن از ریل" : "نمایش در ریل"}
                  aria-label={(item.active ? "پنهان کردن " : "نمایش ") + product.name}
                  onClick={() => run(item.id, () => onUpdate(item.id, { active: !item.active }))}
                >
                  {item.active ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>
                <button
                  type="button"
                  className="special-chip-remove"
                  disabled={pending === item.id}
                  title="حذف از این ریل"
                  aria-label={"حذف " + product.name + " از " + active.label}
                  onClick={() => run(item.id, () => onDelete(item.id))}
                >
                  <X size={15} />
                </button>
              </div>
            );
          })}
          {members.length === 0 && (
            <p className="special-empty">هنوز محصولی به ریل «{active.label}» اضافه نشده است.</p>
          )}
        </div>
      </div>

      <div className="card table-card">
        <div className="table-card-header"><h2>افزودن محصول به «{active.label}»</h2></div>
        <div className="toolbar">
          <div className="toolbar-filters">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجوی نام، کد یا دسته‌بندی محصول..."
              />
            </div>
          </div>
        </div>
        <div className="special-grid">
          {candidates.map((p) => (
            <div key={p.id} className="special-chip">
              {p.images && p.images.length > 0 ? (
                <img src={p.images[0].url} alt="" className="special-chip-thumb" />
              ) : (
                <div className="special-chip-thumb special-chip-thumb--empty"><Package size={14} /></div>
              )}
              <div className="special-chip-body">
                <span className="special-chip-name" title={p.name}>{p.name}</span>
                <span className="special-chip-meta muted">
                  {p.category} · {p.sku}
                </span>
              </div>
              <button
                type="button"
                className="special-chip-add"
                disabled={pending === p.id}
                onClick={() => run(p.id, () => onAdd(active.key, p.id))}
              >
                <Plus size={15} />
                <span>افزودن</span>
              </button>
            </div>
          ))}
          {candidates.length === 0 && (
            <p className="special-empty">محصول دیگری برای افزودن پیدا نشد.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================== REPORTS ============================== */

function Reports({ metrics, products, orders }) {
  const summary = metrics?.summary || {};
  const salesByMonth = (metrics?.sales_by_month || []).map((row) => ({
    month: row.month,
    sales: Math.round((row.sales || 0) / 1000000),
  }));
  const topProducts = metrics?.top_selling_products || [];
  const categoryShare = metrics?.category_share || [];

  const totalSales = summary.total_revenue ?? (orders || []).reduce((sum, o) => sum + (o.total || 0), 0);
  const totalOrders = summary.total_orders ?? (orders || []).length;
  const averageOrder = totalOrders ? Math.round(totalSales / totalOrders) : 0;
  const bestMonth = salesByMonth.reduce(
    (best, row) => (row.sales > best.sales ? row : best),
    { month: "—", sales: 0 },
  );

  const productName = (id) => {
    const found = (products || []).find((p) => p.id === id);
    return found ? found.name : "محصول #" + id;
  };

  return (
    <div className="stack">
      <div className="stats-grid stats-grid--3">
        <StatCard icon={TrendingUp} label="فروش کل" value={toman(totalSales)} delta={`${num(totalOrders)} سفارش`} positive level={82} />
        <StatCard icon={Calendar} label="پرفروش‌ترین ماه" value={bestMonth.month} delta={`${num(bestMonth.sales)} میلیون`} positive level={95} />
        <StatCard icon={ShoppingBag} label="میانگین سفارش" value={toman(averageOrder)} delta={`${num(products ? products.length : 0)} محصول`} positive level={64} />
      </div>

      <div className="card chart-card">
        <h2>فروش ماهانه</h2>
        <p className="muted">بر حسب میلیون تومان — محاسبه‌شده از سفارش‌های پرداخت‌شده</p>
        {salesByMonth.some((row) => row.sales > 0) ? (
          <Suspense fallback={<ChartFallback />}>
            <SalesChart data={salesByMonth} />
          </Suspense>
        ) : (
          <p className="empty-row">هنوز سفارش پرداخت‌شده‌ای برای نمایش نمودار وجود ندارد</p>
        )}
      </div>

      <div className="card table-card">
        <div className="table-card-header"><h2>پرفروش‌ترین محصولات</h2></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>رتبه</th><th>محصول</th><th>فروش (عدد)</th></tr></thead>
            <tbody>
              {topProducts.map((row, index) => (
                <tr key={row.product_id || index}>
                  <td><span className="rank-badge mono">{num(index + 1)}</span></td>
                  <td className="bold">{row.product_name || productName(row.product_id)}</td>
                  <td className="mono">{num(row.total_sold)}</td>
                </tr>
              ))}
              {topProducts.length === 0 && <tr><td colSpan={3} className="empty-row">محصولی برای نمایش نیست</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card chart-card">
        <h2>سهم دسته‌بندی‌ها</h2>
        <p className="muted">بر اساس تعداد محصولات ثبت‌شده</p>
        {categoryShare.length > 0 ? (
          <Suspense fallback={<ChartFallback />}>
            <CategoryShareChart data={categoryShare} />
          </Suspense>
        ) : (
          <p className="empty-row">محصولی برای نمایش نیست</p>
        )}
      </div>
    </div>
  );
}

/* ============================== SPECIAL SECTIONS ============================== */

const matchesProduct = (p, term) => {
  if (!term) return true;
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return (
    (p.name || "").toLowerCase().includes(t) ||
    (p.sku || "").toLowerCase().includes(t) ||
    (p.category || "").toLowerCase().includes(t)
  );
};

function SpecialProducts({ products, onToggleFlag }) {
  const [activeKey, setActiveKey] = useState(SPECIAL_SECTIONS[0].key);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");

  const active = SPECIAL_SECTIONS.find((s) => s.key === activeKey) || SPECIAL_SECTIONS[0];
  // عضویت در اسلایدر و پرچم رویداد ویژه مستقلاند؛ هر محصول قابل افزودن است.
  const inSection = useMemo(
    () => products.filter((p) => !!p[active.key]),
    [products, active.key],
  );
  const candidates = useMemo(
    () =>
      products.filter(
        (p) => !p[active.key] && matchesProduct(p, search),
      ),
    [products, active.key, search],
  );

  const toggle = async (p, next) => {
    setPending(p.id);
    setError("");
    try {
      await onToggleFlag(p, active.key, next);
    } catch (err) {
      // پیام خطا باید دیده شود، وگرنه ادمین فکر می‌کند کلیک بی‌اثر بوده است
      console.error("[special-sections] toggle failed", err);
      setError(
        next
          ? "افزودن محصول انجام نشد. اتصال یا دسترسی مدیر را بررسی کنید."
          : "حذف محصول از این بخش انجام نشد.",
      );
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="stack">
      <div className="info-note">
        <Star size={15} aria-hidden="true" />
        <span>
          این بخش‌ها کاملاً از «اسلایدرها» جدا هستند: محصولی که اینجا اضافه کنید فقط در صفحهٔ اختصاصی همان بخش دیده می‌شود و روی اسلایدر صفحهٔ اصلی اثری ندارد. برعکس هم اعضای اسلایدر صفحهٔ اصلی جداگانه در تب «اسلایدرها» مدیریت می‌شوند.
        </span>
      </div>

      {error ? (
        <p className="special-error" role="alert">{error}</p>
      ) : null}

      <div className="special-tabs" role="tablist" aria-label="بخش‌های ویژه">
        {SPECIAL_SECTIONS.map((s) => {
          const count = products.filter((p) => !!p[s.key]).length;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={s.key === active.key}
              className={cx("special-tab", s.key === active.key && "is-active")}
              onClick={() => setActiveKey(s.key)}
            >
              <span className="special-tab-label">{s.label}</span>
              <span className="special-tab-count">{num(count)}</span>
            </button>
          );
        })}
      </div>

      <div className="special-head">
        <h2>{active.label}</h2>
        <span className="muted">{active.hint}</span>
      </div>

      <div className="card table-card">
        <div className="table-card-header"><h2>محصولات این بخش</h2></div>
        <div className="special-grid">
          {inSection.map((p) => (
            <div key={p.id} className="special-chip">
              {p.images && p.images.length > 0 ? (
                <img src={p.images[0].url} alt="" className="special-chip-thumb" />
              ) : (
                <div className="special-chip-thumb special-chip-thumb--empty"><Package size={14} /></div>
              )}
              <div className="special-chip-body">
                <span className="special-chip-name" title={p.name}>{p.name}</span>
                <span className="special-chip-meta muted">
                  {p.category} · {Number(p.rating || 0).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}
                </span>
              </div>
              <button
                type="button"
                className="special-chip-remove"
                disabled={pending === p.id}
                title="حذف از این بخش"
                aria-label={"حذف " + p.name + " از " + active.label}
                onClick={() => toggle(p, false)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
          {inSection.length === 0 && (
            <p className="special-empty">هنوز محصولی به «{active.label}» اضافه نشده است.</p>
          )}
        </div>
      </div>

      <div className="card table-card">
        <div className="table-card-header"><h2>افزودن محصول به «{active.label}»</h2></div>
        <div className="toolbar">
          <div className="toolbar-filters">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجوی نام، کد یا دسته‌بندی محصول..."
              />
            </div>
          </div>
        </div>
        <div className="special-grid">
          {candidates.map((p) => (
            <div key={p.id} className="special-chip">
              {p.images && p.images.length > 0 ? (
                <img src={p.images[0].url} alt="" className="special-chip-thumb" />
              ) : (
                <div className="special-chip-thumb special-chip-thumb--empty"><Package size={14} /></div>
              )}
              <div className="special-chip-body">
                <span className="special-chip-name" title={p.name}>{p.name}</span>
                <span className="special-chip-meta muted">
                  {p.category} · {p.sku}
                </span>
              </div>
              <button
                type="button"
                className="special-chip-add"
                disabled={pending === p.id}
                onClick={() => toggle(p, true)}
              >
                <Plus size={15} />
                <span>افزودن</span>
              </button>
            </div>
          ))}
          {candidates.length === 0 && (
            <p className="special-empty">محصول دیگری برای افزودن پیدا نشد.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================== MESSAGES (پیامک به مشتریان) ============================== */

function MessagesSection({ messages, customers, onSend, onDelete }) {
  const [text, setText] = useState("");
  const [targetMode, setTargetMode] = useState("all");
  const [selectedPhones, setSelectedPhones] = useState(new Set());
  const [manualPhone, setManualPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackErr, setFeedbackErr] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (id) => {
    setDeletingId(id);
    setFeedback("");
    setFeedbackErr("");
    try {
      await onDelete(id);
      setFeedback("پیام حذف و از بخش «پیام‌های من» کاربر نیز حذف شد ✓");
    } catch (err) {
      setFeedbackErr(faError(err, "حذف ناموفق بود"));
    } finally {
      setDeletingId(null);
    }
  };

  const togglePhone = (phone) => {
    setSelectedPhones((prev) => {
      const s = new Set(prev);
      if (s.has(phone)) s.delete(phone);
      else s.add(phone);
      return s;
    });
  };

  const addManualPhone = () => {
    const p = manualPhone.trim();
    if (!p) return;
    setSelectedPhones((prev) => new Set(prev).add(p));
    setManualPhone("");
  };

  const handleSend = async () => {
    setFeedback("");
    setFeedbackErr("");
    if (!text.trim()) {
      setFeedbackErr("متن پیام را وارد کنید");
      return;
    }
    let phones;
    if (targetMode === "all") phones = [];
    else if (selectedPhones.size === 0) {
      setFeedbackErr("حداقل یک مشتری (گیرنده) را انتخاب کنید");
      return;
    } else {
      phones = Array.from(selectedPhones);
    }
    setSubmitting(true);
    try {
      const res = await onSend({ text: text.trim(), target: targetMode, phones });
      setFeedback("پیام برای " + num(res.phones || res.created || phones.length) + " نفر ارسال شد ✓");
      setText("");
      setSelectedPhones(new Set());
    } catch (err) {
      setFeedbackErr(faError(err, "ارسال ناموفق بود"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack messages-section">
      <div className="card">
        <div className="section-head">
          <MessageSquareText size={18} />
          <div>
            <h2>ارسال پیامک به مشتریان</h2>
            <p className="muted small">پیام شما در بخش «پیام‌های من» برای مشتری نمایش داده می‌شود و بالای آیکن زنگش نشانگر قرمز می‌آید.</p>
          </div>
        </div>

        <Field label="متن پیام">
          <textarea
            rows={4}
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            placeholder="متن پیامک را بنویسید..."
          />
          <p className="muted small" style={{ textAlign: "left", marginTop: 4 }}>{num(text.length)} / ۱٬۰۰۰</p>
        </Field>

        <Field label="گیرنده‌ها">
          <div className="radio-row">
            <label className="radio-label">
              <input type="radio" checked={targetMode === "all"} onChange={() => setTargetMode("all")} />
              همه مشتریان ({num(customers.length)} نفر)
            </label>
            <label className="radio-label">
              <input type="radio" checked={targetMode === "customers"} onChange={() => setTargetMode("customers")} />
              انتخاب مشتری
            </label>
          </div>

          {targetMode === "all" && (
            <>
              <p className="muted small">این پیام برای <strong>{num(customers.length)} مشتری</strong> ارسال می‌شود:</p>
              <div className="customers-chip-list is-preview">
                {customers.map((c) => (
                  <span key={c.id} className="chip">
                    <span className="chip-name">{c.name || "کاربر"}</span>
                    <span className="chip-phone mono">{c.phone}</span>
                  </span>
                ))}
                {customers.length === 0 && <p className="muted small">مشتری ثبت‌شده‌ای وجود ندارد.</p>}
              </div>
            </>
          )}

          {targetMode === "customers" && (
            <>
              <div className="phone-picker-row">
                <input
                  className="mono"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="شماره جدید (مثال: 0912XXXXXXX)"
                  style={{ flex: 1 }}
                />
                <button type="button" className="btn btn-ghost" onClick={addManualPhone} disabled={!manualPhone.trim()}>
                  <Plus size={16} /> افزودن
                </button>
              </div>

              <div className="customers-chip-list">
                {customers.map((c) => (
                  <label key={c.id} className={`chip ${selectedPhones.has(c.phone) ? "is-selected" : ""}`}>
                    <input
                      type="checkbox"
                      checked={selectedPhones.has(c.phone)}
                      onChange={() => togglePhone(c.phone)}
                    />
                    <span className="chip-name">{c.name || "کاربر"}</span>
                    <span className="chip-phone mono">{c.phone}</span>
                  </label>
                ))}
                {customers.length === 0 && <p className="muted small">مشتری ثبت‌شده‌ای وجود ندارد.</p>}
              </div>
              <p className="muted small">
                انتخاب‌شده: {num(selectedPhones.size)} نفر
                {selectedPhones.size > 0 && " — " + Array.from(selectedPhones).join("، ")}
              </p>
            </>
          )}
        </Field>

        {feedback && <p className="form-success">{feedback}</p>}
        {feedbackErr && <p className="form-error">{feedbackErr}</p>}

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSend}
          disabled={submitting || !text.trim()}
        >
          <Send size={16} />
          {submitting ? "در حال ارسال..." : "ارسال پیامک"}
        </button>
      </div>

      <div className="card">
        <div className="section-head">
          <Bell size={18} />
          <h2>تاریخچه پیام‌های ارسالی</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>گیرنده</th>
                <th>متن پیام</th>
                <th>وضعیت</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {messages.length === 0 ? (
                <tr>
                  <td colSpan={4} className="empty-row">هنوز پیامی ارسال نشده است</td>
                </tr>
              ) : (
                messages.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <span className="bold small">{m.customer || "—"}</span>
                      <span className="mono muted small" dir="ltr"> ({m.phone})</span>
                    </td>
                    <td className="small">{m.text}</td>
                    <td>
                      {m.is_read
                        ? <Badge status="خوانده شده" />
                        : <Badge status="جدید" />}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => handleDelete(m.id)}
                        disabled={deletingId === m.id}
                        aria-label="حذف پیام"
                        title="حذف پیام (برای کاربر هم حذف می‌شود)"
                      >
                        {deletingId === m.id ? <RefreshCw size={14} className="spin" /> : <Trash2 size={14} />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================== CATEGORIES (دسته‌بندی‌ها) ============================== */

function CategoriesManager({ categories, onCreate, onUpdate, onDelete }) {
  const [newName, setNewName] = useState("");
  const [newSubs, setNewSubs] = useState("");
  const [newOrder, setNewOrder] = useState("0");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editSubs, setEditSubs] = useState("");
  const [editOrder, setEditOrder] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const parseSubs = (raw) => raw.split(/[,،\n]/).map((s) => s.trim()).filter(Boolean);

  const resetForm = () => { setNewName(""); setNewSubs(""); setNewOrder("0"); setError(""); setFeedback(""); };

  const handleCreate = async () => {
    if (!newName.trim()) { setError("نام دسته را وارد کنید"); return; }
    setBusy(true); setError(""); setFeedback("");
    try {
      const subs = parseSubs(newSubs);
      await onCreate({ name: newName.trim(), subgroups: subs, order: Number(newOrder) || 0 });
      resetForm();
      setFeedback("دسته جدید اضافه شد ✓");
    } catch (err) {
      setError(faError(err, "افزودن دسته ناموفق بود"));
    } finally { setBusy(false); }
  };

  const handleUpdate = async () => {
    if (!editName.trim()) { setError("نام دسته را وارد کنید"); return; }
    setBusy(true); setError(""); setFeedback("");
    try {
      const subs = parseSubs(editSubs);
      await onUpdate(editingId, { name: editName.trim(), subgroups: subs, order: Number(editOrder) || 0 });
      setEditingId(null);
      setFeedback("دسته به‌روزرسانی شد ✓");
    } catch (err) {
      setError(faError(err, "ویرایش ناموفق بود"));
    } finally { setBusy(false); }
  };

  const handleDelete = async (id) => {
    setBusy(true); setError(""); setFeedback("");
    try {
      await onDelete(id);
      setFeedback("دسته حذف شد ✓");
    } catch (err) {
      setError(faError(err, "حذف ناموفق بود"));
    } finally { setBusy(false); }
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="section-head">
          <FolderOpen size={18} />
          <div>
            <h2>افزودن دسته‌بندی جدید</h2>
            <p className="muted small">زیردسته‌ها را با «،» یا Enter از هم جدا کنید.</p>
          </div>
        </div>
        <div className="field-grid">
          <Field label="نام دسته">
            <input disabled={busy} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="مثلاً کارت صدا" />
          </Field>
          <Field label="زیردسته‌ها (اختیاری)">
            <input disabled={busy} value={newSubs} onChange={(e) => setNewSubs(e.target.value)} placeholder="مثلاً USB، حرفه‌ای، اقتصادی" />
          </Field>
          <Field label="ترتیب نمایش">
            <input disabled={busy} type="number" className="mono" value={newOrder} onChange={(e) => setNewOrder(e.target.value)} />
          </Field>
        </div>
        {error && <p className="form-error">{error}</p>}
        {feedback && <p className="form-success">{feedback}</p>}
        <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy}>
          <Plus size={16} /> افزودن دسته
        </button>
      </div>

      <div className="card">
        <div className="section-head">
          <Layers size={18} />
          <h2>دسته‌بندی‌های موجود ({num(categories.length)})</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>ترتیب</th><th>نام دسته</th><th>زیردسته‌ها</th><th></th></tr>
            </thead>
            <tbody>
              {categories.length === 0 ? (
                <tr><td colSpan={4} className="empty-row">دسته‌ای ثبت نشده است</td></tr>
              ) : (
                categories.map((c) => (
                  <tr key={c.id}>
                    <td className="mono muted">
                      {editingId === c.id ? (
                        <input
                          type="number"
                          className="mono"
                          value={editOrder}
                          onChange={(e) => setEditOrder(e.target.value)}
                          style={{ width: 80 }}
                        />
                      ) : (
                        num(c.order ?? c.display_order ?? 0)
                      )}
                    </td>
                    <td className="bold">
                      {editingId === c.id ? (
                        <input className="mono" value={editName} onChange={(e) => setEditName(e.target.value)} style={{ width: '100%' }} />
                      ) : (
                        c.name
                      )}
                    </td>
                    <td className="small">
                      {editingId === c.id ? (
                        <input value={editSubs} onChange={(e) => setEditSubs(e.target.value)} placeholder="زیردسته‌ها با «،» جدا شوند" className="mono" style={{ width: '100%' }} />
                      ) : (
                        (c.subgroups && c.subgroups.length ? c.subgroups.join("، ") : <span className="muted">—</span>)
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        {editingId === c.id ? (
                          <>
                            <button type="button" className="icon-btn" onClick={handleUpdate} disabled={busy} aria-label="ذخیره دسته" title="ذخیره">
                              <Check size={14} />
                            </button>
                            <button type="button" className="icon-btn" onClick={() => setEditingId(null)} disabled={busy} aria-label="انصراف">
                              <X size={14} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => { setEditingId(c.id); setEditName(c.name); setEditSubs((c.subgroups || []).join("، ")); setEditOrder(String(c.order ?? c.display_order ?? 0)); setError(""); setFeedback(""); }}
                              aria-label={"ویرایش " + c.name}
                              title="ویرایش"
                            >
                              <Pencil size={14} />
                            </button>
                            <button type="button" className="icon-btn icon-btn--danger" onClick={() => handleDelete(c.id)} disabled={busy} aria-label={"حذف " + c.name}>
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================== REVIEWS (دیدگاه‌ها) ============================== */

function ReviewsManager({ reviews, onDelete, onUpdate }) {
  const [deletingId, setDeletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    if (filter === "pending") return reviews.filter((review) => !review.is_approved);
    if (filter === "approved") return reviews.filter((review) => review.is_approved);
    return reviews;
  }, [reviews, filter]);

  const pendingCount = reviews.filter((review) => !review.is_approved).length;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeletingId(id);
    setError("");
    setFeedback("");
    try {
      await onDelete(id);
      setFeedback("دیدگاه حذف شد ✓");
      setDeleteTarget(null);
    } catch (err) {
      setError(faError(err, "حذف دیدگاه ناموفق بود"));
    } finally {
      setDeletingId(null);
    }
  };

  const toggleApproved = async (review) => {
    setBusyId(review.id);
    setError("");
    setFeedback("");
    try {
      await onUpdate(review.id, { is_approved: !review.is_approved });
      setFeedback(review.is_approved ? "دیدگاه از نمایش عمومی خارج شد" : "دیدگاه تأیید و منتشر شد ✓");
    } catch (err) {
      setError(faError(err, "تغییر وضعیت دیدگاه ناموفق بود"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="special-tabs" style={{ margin: 0 }}>
          {[
            { key: "all", label: "همه", count: reviews.length },
            { key: "pending", label: "در انتظار تأیید", count: pendingCount },
            { key: "approved", label: "تأیید شده", count: reviews.length - pendingCount },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={cx("special-tab", filter === tab.key && "is-active")}
              onClick={() => setFilter(tab.key)}
            >
              <span className="special-tab-label">{tab.label}</span>
              <span className="special-tab-count">{num(tab.count)}</span>
            </button>
          ))}
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}
      {feedback && <p className="form-success">{feedback}</p>}

      <div className="card">
        <div className="section-head">
          <MessagesSquare size={18} />
          <h2>دیدگاه‌های ثبت‌شده ({num(filtered.length)})</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>محصول</th><th>کاربر</th><th>امتیاز</th><th>دیدگاه</th><th>وضعیت</th><th>تاریخ</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="empty-row">دیدگاهی در این بخش وجود ندارد</td></tr>
              ) : (
                filtered.map((review) => (
                  <tr key={review.id}>
                    <td className="bold cell-wide">{review.product_name || ("#" + review.product_id)}</td>
                    <td className="small">{review.author || review.user_name || "—"}</td>
                    <td>
                      <span className="mono bold" style={{ color: "#c28b00" }}>{review.rating != null ? review.rating : "—"}</span>
                      <span className="muted"> / ۵</span>
                    </td>
                    <td className="small">{review.comment || "—"}</td>
                    <td>
                      <span className={cx("badge", review.is_approved ? "badge--success" : "badge--neutral")}>
                        {review.is_approved ? "منتشر شده" : "در انتظار"}
                      </span>
                    </td>
                    <td className="mono muted small">{faDate(review.created_at)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => toggleApproved(review)}
                          disabled={busyId === review.id}
                        >
                          {busyId === review.id
                            ? <RefreshCw size={13} className="spin" />
                            : review.is_approved ? <EyeOff size={13} /> : <Eye size={13} />}
                          {review.is_approved ? "لغو انتشار" : "تأیید"}
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          onClick={() => setDeleteTarget(review)}
                          disabled={deletingId === review.id}
                        >
                          {deletingId === review.id ? <RefreshCw size={13} className="spin" /> : <Trash2 size={13} />}
                          حذف دیدگاه
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deleteTarget && (
        <Modal title="حذف دیدگاه" onClose={() => !deletingId && setDeleteTarget(null)}>
          <p className="muted" style={{ marginBottom: 20 }}>
            دیدگاه «{deleteTarget.author || deleteTarget.user_name || "کاربر"}» درباره «{deleteTarget.product_name || ("#" + deleteTarget.product_id)}» برای همیشه حذف می‌شود. این کار قابل بازگشت نیست.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-danger btn-block" onClick={handleDelete} disabled={Boolean(deletingId)}>
              {deletingId ? "در حال حذف..." : "حذف دیدگاه"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)} disabled={Boolean(deletingId)}>
              انصراف
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ============================== MAIN APP ============================== */

export default function AdminPanel() {
  const hasToken = Boolean(getAccessToken());
  const cached = hasToken ? adminDataCache : null;

  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [authState, setAuthState] = useState(() => {
    if (!hasToken) return "guest";
    return cached ? "admin" : "checking";
  }); // checking | guest | admin
  const [admin, setAdmin] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const [products, setProducts] = useState(cached?.products || []);
  const [orders, setOrders] = useState(cached?.orders || []);
  const [ordersFilterSeed, setOrdersFilterSeed] = useState("همه");
  const [customers, setCustomers] = useState(cached?.customers || []);
  const [articles, setArticles] = useState(cached?.articles || []);
  const [popularSearches, setPopularSearches] = useState(cached?.popularSearches || []);
  const [messages, setMessages] = useState(cached?.messages || []);
  const [sliders, setSliders] = useState(cached?.sliders || []);
  const [sectionSliders, setSectionSliders] = useState(cached?.sectionSliders || []);
  const [categorySlides, setCategorySlides] = useState(cached?.categorySlides || []);
  const [categories, setCategories] = useState(cached?.categories || []);
  const [reviews, setReviews] = useState(cached?.reviews || []);
  const [metrics, setMetrics] = useState(cached?.metrics || null);
  const [settings, setSettings] = useState(cached?.settings || null);

  const [loading, setLoading] = useState(() => hasToken && !cached);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadWarnings, setLoadWarnings] = useState([]);

  // همگام‌سازی کش سطح ماژول با آخرین وضعیت (پس از هر تغییر در پنل)
  useEffect(() => {
    if (authState !== "admin") return;
    adminDataCache = {
      products, orders, customers, articles, messages, sliders, sectionSliders,
      categorySlides, categories, reviews, popularSearches, metrics, settings,
    };
  }, [
    authState, products, orders, customers, articles, messages, sliders, sectionSliders,
    categorySlides, categories, reviews, popularSearches, metrics, settings,
  ]);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setLoadError("");
    setLoadWarnings([]);

    const results = await Promise.allSettled([
      fetchProducts(),
      fetchOrders(),
      fetchCustomers(),
      fetchArticles(),
      fetchAdminMessages(),
      fetchHomeSliders(),
      fetchCategorySlides(),
      fetchAdminCategories(),
      fetchAllReviews(),
      fetchPopularSearchesAdmin(),
      fetchSectionSliders(),
      fetchDashboardMetrics(),
      fetchSiteSettings(),
    ]);

    const labels = [
      "محصولات", "سفارش‌ها", "مشتریان", "مقالات", "پیامک‌ها", "اسلایدر صفحه اصلی",
      "اسلایدر دسته‌بندی‌ها", "دسته‌بندی‌ها", "دیدگاه‌ها", "جستجوهای پرطرفدار",
      "ریل‌های بخش‌ها", "آمار داشبورد", "تنظیمات فروشگاه",
    ];
    const setters = [
      (value) => setProducts(value || []),
      (value) => setOrders(value || []),
      (value) => setCustomers(value || []),
      (value) => setArticles(value || []),
      (value) => setMessages(value || []),
      (value) => setSliders(value || []),
      (value) => setCategorySlides(value || []),
      (value) => setCategories(value || []),
      (value) => setReviews(value || []),
      (value) => setPopularSearches(value || []),
      (value) => setSectionSliders(value || []),
      (value) => setMetrics(value || null),
      (value) => setSettings(value || null),
    ];

    const warnings = [];
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        setters[index](result.value);
      } else {
        warnings.push(labels[index]);
      }
    });

    if (warnings.length === labels.length) {
      const first = results.find((result) => result.status === "rejected");
      setLoadError(faError(first?.reason, "اتصال به سرور برقرار نشد"));
    } else if (warnings.length > 0) {
      setLoadWarnings(warnings);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    let active = true;
    const token = getAccessToken();

    if (!token) {
      adminDataCache = null;
      setAuthState("guest");
      setLoading(false);
      return () => { active = false; };
    }

    // اگر کش درون‌حافظه‌ای داریم، صفحه فوراً بدون صفحهٔ انتظار نمایش داده می‌شود و داده‌ها در پس‌زمینه تازه می‌شوند
    const hasCache = Boolean(adminDataCache);

    fetchAdminMe()
      .then((data) => {
        if (!active) return;
        setAdmin(data);
        setAuthState("admin");
        loadAll(hasCache);
      })
      .catch((err) => {
        if (!active) return;
        if (err && (err.unauthorized || err.status === 401 || err.status === 403)) {
          clearAuth();
          adminDataCache = null;
          setAuthState("guest");
          setLoading(false);
          setRefreshing(false);
        } else {
          setAuthState("admin");
          if (!hasCache) {
            setLoadError(faError(err, "بررسی دسترسی مدیر ممکن نشد"));
            setLoading(false);
          } else {
            setRefreshing(false);
          }
        }
      });

    return () => { active = false; };
  }, [loadAll]);

  const selectTab = (key) => {
    setActiveTab(key);
    setMobileNavOpen(false);
  };

  const goToOrders = (filterStatus) => {
    setOrdersFilterSeed(filterStatus || "همه");
    selectTab("orders");
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutAdmin();
    } finally {
      adminDataCache = null;
      setAdmin(null);
      setRefreshing(false);
      setAuthState("guest");
      setLoggingOut(false);
      setActiveTab("dashboard");
    }
  };

  const handleLoginSuccess = (adminData) => {
    setAdmin(adminData || null);
    setAuthState("admin");
    loadAll();
  };

  const handleUpdateOrderStatus = async (id, status) => {
    const updated = await updateOrderStatus(id, status);
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...updated, status: (updated && updated.status) || status } : o)));
    return updated;
  };

  const handleUpdateOrderAdmin = async (code, patch) => {
    const updated = await updateOrderAdmin(code, patch);
    setOrders((prev) => prev.map((o) => (o.id === code ? { ...o, ...updated } : o)));
    return updated;
  };

  const handleCreateArticle = async (payload) => {
    const created = await createArticle(payload);
    setArticles((prev) => [created, ...prev]);
  };

  const handleUpdateArticle = async (id, payload) => {
    const updated = await updateArticle(id, payload);
    setArticles((prev) => prev.map((a) => (a.id === id ? updated : a)));
  };

  const handleBlockCustomer = async (customer, isBlocked) => {
    const updated = await setCustomerBlocked(customer.id, isBlocked);
    setCustomers((prev) =>
      prev.map((c) => (c.id === customer.id ? { ...c, is_blocked: Boolean(updated.is_blocked), is_active: Boolean(updated.is_active) } : c)),
    );
    return updated;
  };

  const handleDeleteCustomer = async (customer) => {
    await deleteCustomer(customer.id);
    setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
    setOrders((prev) => prev.map((o) => (o.userId === customer.id ? { ...o, userId: null } : o)));
  };

  const handleCreatePopularSearch = async (payload) => {
    const created = await createPopularSearch(payload);
    setPopularSearches((prev) => sortPopularSearches([...prev, created]));
  };

  const handleUpdatePopularSearch = async (id, payload) => {
    const updated = await updatePopularSearch(id, payload);
    setPopularSearches((prev) => sortPopularSearches(prev.map((s) => (s.id === id ? updated : s))));
  };

  const handleDeletePopularSearch = async (id) => {
    await deletePopularSearch(id);
    setPopularSearches((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDeleteArticle = async (id) => {
    await deleteArticle(id);
    setArticles((prev) => prev.filter((a) => a.id !== id));
  };

  const handleCreateProduct = async (payload) => {
    const created = await createProduct(payload);
    setProducts((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateProduct = async (id, payload) => {
    const updated = await updateProduct(id, payload);
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  };

  const handleDeleteProduct = async (id) => {
    await deleteProduct(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleQuickRating = async (p, delta) => {
    const next = Math.max(0, Math.min(5, Math.round((Number(p.rating) || 0) * 2 + delta * 2) / 2));
    const updated = await updateProductSelection(p.id, { rating: next });
    setProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    return updated;
  };

  const handleToggleProductFlag = async (p, flag, value) => {
    const updated = await updateProductSelection(p.id, { [flag]: value });
    setProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    return updated;
  };

  const handleCreateSlider = async (payload) => {
    const created = await createHomeSlider(payload);
    setSliders((prev) => [...prev, created]);
  };

  const handleUpdateSlider = async (id, payload) => {
    const updated = await updateHomeSlider(id, payload);
    setSliders((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleDeleteSlider = async (id) => {
    await deleteHomeSlider(id);
    setSliders((prev) => prev.filter((s) => s.id !== id));
  };

  const handleAddSectionSliderItem = async (section, productId) => {
    const created = await createSectionSliderItem(section, productId);
    setSectionSliders((prev) => [...prev, created]);
    return created;
  };

  const handleUpdateSectionSlider = async (id, payload) => {
    const updated = await updateSectionSliderItem(id, payload);
    setSectionSliders((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updated } : s)),
    );
    return updated;
  };

  const handleDeleteSectionSlider = async (id) => {
    await deleteSectionSlider(id);
    setSectionSliders((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCreateCategorySlide = async (payload) => {
    const created = await createCategorySlide(payload);
    setCategorySlides((prev) => [...prev, created]);
  };

  const handleUpdateCategorySlide = async (id, payload) => {
    const updated = await updateCategorySlide(id, payload);
    setCategorySlides((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleDeleteCategorySlide = async (id) => {
    await deleteCategorySlide(id);
    setCategorySlides((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSendMessage = async (payload) => {
    const res = await sendAdminMessage(payload);
    const list = await fetchAdminMessages();
    setMessages(list || []);
    return res;
  };

  const handleDeleteMessage = async (id) => {
    await deleteAdminMessage(id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  const handleCreateCategory = async (payload) => {
    const created = await createAdminCategory(payload);
    setCategories((prev) => [...prev, created]);
    return created;
  };

  const handleUpdateCategory = async (id, payload) => {
    const updated = await updateAdminCategory(id, payload);
    setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
    return updated;
  };

  const handleDeleteCategory = async (id) => {
    await deleteAdminCategory(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const handleDeleteReview = async (id) => {
    await deleteReview(id);
    setReviews((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateReview = async (id, payload) => {
    const updated = await updateReview(id, payload);
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated } : r)));
    return updated;
  };

  if (authState === "checking" || (authState === "admin" && loading)) {
    return (
      <div className="app" dir="rtl" lang="fa">
        <FullScreenState kind="loading" />
      </div>
    );
  }

  if (authState === "guest") {
    return (
      <div className="app" dir="rtl" lang="fa">
        <AdminLoginForm onLoginSuccess={handleLoginSuccess} />
      </div>
    );
  }

  if (loadError && products.length === 0 && orders.length === 0) {
    return (
      <div className="app" dir="rtl" lang="fa">
        <FullScreenState kind="error" message={loadError} onRetry={() => loadAll(false)} />
      </div>
    );
  }

  const pendingReviews = reviews.filter((review) => !review.is_approved).length;
  const pendingContact = metrics?.summary?.pending_messages_count ?? 0;
  const pendingQuestions = metrics?.summary?.unanswered_questions_count ?? 0;
  const alertsCount = pendingReviews + pendingContact + pendingQuestions;

  return (
    <div className="app" dir="rtl" lang="fa">
      <div className="layout">
        {mobileNavOpen && (
          <div className="sidebar-backdrop" onClick={() => setMobileNavOpen(false)} role="presentation" />
        )}

        <aside className={cx("sidebar", !sidebarOpen && "is-collapsed", mobileNavOpen && "is-mobile-open")} aria-label="منوی اصلی">
          <div className="sidebar-header">
            {sidebarOpen && (
              <div className="sidebar-brand">
                <div className="sidebar-logo">
                  <Volume2 size={17} />
                  <span className="pulse-dot" />
                </div>
                <div className="sidebar-titles">
                  <p className="sidebar-title">آوای انعکاس</p>
                  <p className="sidebar-subtitle">پنل مدیریت</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="icon-btn sidebar-collapse-btn"
              aria-label={sidebarOpen ? "جمع کردن منو" : "باز کردن منو"}
              aria-expanded={sidebarOpen}
            >
              <Menu size={17} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setMobileNavOpen(false)} className="icon-btn sidebar-close-btn" aria-label="بستن منو">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <nav className="nav">
            {NAV.map((item) => {
              const active = activeTab === item.key;
              const badge =
                item.key === "reviews" ? pendingReviews
                  : item.key === "questions" ? pendingQuestions
                    : item.key === "contactMessages" ? pendingContact
                      : 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectTab(item.key)}
                  className={cx("nav-item", active && "is-active")}
                  aria-current={active ? "page" : undefined}
                  title={item.label}
                >
                  <span className="nav-dot" aria-hidden="true" />
                  <item.icon size={17} aria-hidden="true" />
                  {sidebarOpen && <span>{item.label}</span>}
                  {sidebarOpen && badge > 0 && <span className="nav-badge mono">{num(badge)}</span>}
                </button>
              );
            })}
          </nav>

          {sidebarOpen && (
            <div className="sidebar-footer">
              <div className="status-panel">
                <div className="status-panel-title"><Radio size={13} className="icon-pulse" /> وضعیت سیستم</div>
                <p>همه سرویس‌ها فعال هستند</p>
              </div>
            </div>
          )}
        </aside>

        <main className="main">
          <header className="topbar">
            <div className="topbar-start">
              <button type="button" onClick={() => setMobileNavOpen(true)} className="icon-btn mobile-menu-btn" aria-label="باز کردن منو">
                <Menu size={18} aria-hidden="true" />
              </button>
              <h1>{NAV.find((n) => n.key === activeTab)?.label}</h1>
            </div>
            <div className="topbar-actions">
              <button
                type="button"
                className="icon-btn"
                aria-label="تازه‌سازی اطلاعات پنل"
                title={refreshing ? "در حال تازه‌سازی..." : "تازه‌سازی اطلاعات"}
                onClick={() => loadAll(true)}
                disabled={refreshing}
              >
                <RefreshCw size={16} className={refreshing ? "spin" : ""} aria-hidden="true" />
              </button>
              <button type="button" className="icon-btn" aria-label="اعلان‌ها" onClick={() => selectTab("reviews")} title="موارد نیازمند بررسی">
                <Bell size={17} aria-hidden="true" />
                {alertsCount > 0 && <span className="notif-dot" aria-hidden="true" />}
              </button>
              <div className="admin-identity">
                <span className="avatar" aria-label="حساب کاربری مدیر" role="img">
                  {(admin?.name || "مد").slice(0, 1)}
                </span>
                <div className="admin-identity-text">
                  <span className="bold small">{admin?.name || "مدیر"}</span>
                  <span className="mono muted small" dir="ltr">{admin?.phone || ""}</span>
                </div>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={handleLogout} disabled={loggingOut}>
                {loggingOut ? <RefreshCw size={14} className="spin" /> : <LogOut size={14} />}
                خروج
              </button>
            </div>
          </header>

          <div className="content">
            {loadWarnings.length > 0 && (
              <div className="inline-error" role="alert">
                <span>
                  این بخش‌ها بارگذاری نشدند: {loadWarnings.join("، ")}
                </span>
                <button type="button" className="link-btn" onClick={() => loadAll(false)}>تلاش مجدد</button>
              </div>
            )}

            {activeTab === "dashboard" && (
              <Dashboard
                metrics={metrics}
                products={products}
                orders={orders}
                onGo={selectTab}
                onGoOrders={goToOrders}
              />
            )}

            {activeTab === "products" && (
              <Products
                products={products}
                categories={categories}
                onCreate={handleCreateProduct}
                onUpdate={handleUpdateProduct}
                onDelete={handleDeleteProduct}
                onQuickRating={handleQuickRating}
                onToggleFlag={handleToggleProductFlag}
              />
            )}

            {activeTab === "events" && (
              <SpecialProducts
                products={products}
                onToggleFlag={handleToggleProductFlag}
              />
            )}

            {activeTab === "special" && (
              <SectionSliders
                sliders={sectionSliders}
                products={products}
                onAdd={handleAddSectionSliderItem}
                onUpdate={handleUpdateSectionSlider}
                onDelete={handleDeleteSectionSlider}
              />
            )}

            {activeTab === "sliders" && (
              <HomeSliders
                sliders={sliders}
                onCreate={handleCreateSlider}
                onUpdate={handleUpdateSlider}
                onDelete={handleDeleteSlider}
              />
            )}

            {activeTab === "categorySlides" && (
              <CategorySlides
                slides={categorySlides}
                onCreate={handleCreateCategorySlide}
                onUpdate={handleUpdateCategorySlide}
                onDelete={handleDeleteCategorySlide}
              />
            )}

            {activeTab === "categories" && (
              <CategoriesManager
                categories={categories}
                onCreate={handleCreateCategory}
                onUpdate={handleUpdateCategory}
                onDelete={handleDeleteCategory}
              />
            )}

            {activeTab === "reviews" && (
              <ReviewsManager
                reviews={reviews}
                onDelete={handleDeleteReview}
                onUpdate={handleUpdateReview}
              />
            )}

            {activeTab === "questions" && <Questions />}

            {activeTab === "coupons" && <Coupons />}

            {activeTab === "orders" && (
              <Orders
                orders={orders}
                onUpdateStatus={handleUpdateOrderStatus}
                onUpdateOrder={handleUpdateOrderAdmin}
                initialStatusFilter={ordersFilterSeed}
                settings={settings}
              />
            )}

            {activeTab === "invoices" && (
              <Invoices
                orders={orders}
                settings={settings}
                onSettingsUpdated={(updated) =>
                  setSettings((prev) => ({ ...(prev || {}), ...(updated || {}) }))
                }
              />
            )}

            {activeTab === "customers" && (
              <Customers
                customers={customers}
                onBlockToggle={handleBlockCustomer}
                onDelete={handleDeleteCustomer}
              />
            )}

            {activeTab === "popularSearches" && (
              <PopularSearches
                items={popularSearches}
                onCreate={handleCreatePopularSearch}
                onUpdate={handleUpdatePopularSearch}
                onDelete={handleDeletePopularSearch}
              />
            )}

            {activeTab === "messages" && (
              <MessagesSection
                messages={messages}
                customers={customers}
                onSend={handleSendMessage}
                onDelete={handleDeleteMessage}
              />
            )}

            {activeTab === "contactMessages" && <ContactMessages />}

            {activeTab === "articles" && (
              <Articles
                articles={articles}
                onCreate={handleCreateArticle}
                onUpdate={handleUpdateArticle}
                onDelete={handleDeleteArticle}
              />
            )}

            {activeTab === "reports" && (
              <Reports metrics={metrics} products={products} orders={orders} />
            )}

            {activeTab === "admins" && <Admins currentAdmin={admin} />}

            {activeTab === "settings" && <SiteSettings />}
          </div>
        </main>
      </div>
    </div>
  );
}
