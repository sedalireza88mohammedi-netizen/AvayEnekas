/**
 * ================================================================
 *  API SERVICE LAYER — اتصال مستقیم پنل ادمین به بک‌اند واقعی
 *  (هیچ دیتای فیک / mock در اینجا وجود ندارد)
 * ================================================================
 *
 * احراز هویت: توکن JWT مدیر در هدر Authorization ارسال می‌شود.
 * اگر توکن منقضی شود، یک بار به‌صورت خودکار refresh و درخواست تکرار می‌شود.
 * خطاهای ۴۰۱/۴۰۳ برای صفحات مدیریتی با پرچم unauthorized مشخص می‌شوند.
 * ================================================================
 */

import { API_BASE_URL, mediaUrl } from "../../api";
import { clearAuth, getAccessToken, getRefreshToken, setAuth } from "../../auth";
import { refreshAccessToken } from "../../authRefresh";

export { API_BASE_URL, mediaUrl };

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** تبدیل خطا به متن کاربرپسند فارسی؛ خطاهای خام انگلیسی هرگز به UI نمی‌رسند */
export function faError(err, fallback = "خطا در برقراری ارتباط با سرور") {
  const msg = err && err.message ? String(err.message) : "";
  if (!msg) return fallback;
  if (/[آ-ی]/.test(msg)) return msg;
  return fallback;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// اگر سرور یا شبکه پاسخ ندهد، درخواست نباید تا ابد معلق بماند؛ وگرنه
// صفحهٔ «در حال بارگذاری» پنل مدیریت هیچ‌وقت تمام نمی‌شود.
const REQUEST_TIMEOUT_MS = 15000;

async function request(path, options = {}, allowRefresh = true) {
  const { headers: extraHeaders, signal: externalSignal, noAuth, ...rest } = options;
  const method = (rest.method || "GET").toUpperCase();

  const buildInit = () => {
    const headers = { ...(extraHeaders || {}) };
    const token = noAuth ? null : getAccessToken();
    if (token) headers.Authorization = "Bearer " + token;

    let signal = externalSignal;
    let done = () => {};
    if (!signal) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      signal = controller.signal;
      done = () => clearTimeout(timer);
    }
    return { init: { ...rest, headers, signal }, done };
  };

  const TIMEOUT_MESSAGE = "پاسخ سرور بیش از حد طول کشید؛ لطفاً دوباره تلاش کنید";

  let res;
  let built = buildInit();
  try {
    res = await fetch(API_BASE_URL + path, built.init);
    built.done();
  } catch {
    built.done();
    if (method === "GET" || method === "HEAD") {
      // کانکشن keep-alive کهنه ممکن است بسته شود؛ یک بار با سوکت تازه تلاش می‌کنیم
      await sleep(400);
      built = buildInit();
      try {
        res = await fetch(API_BASE_URL + path, built.init);
        built.done();
      } catch {
        built.done();
        throw new Error(TIMEOUT_MESSAGE);
      }
    } else {
      throw new Error(TIMEOUT_MESSAGE);
    }
  }

  if (!noAuth && res.status === 401 && allowRefresh && getRefreshToken()) {
    const refreshed = await refreshAccessToken(API_BASE_URL);
    if (refreshed) {
      return request(path, options, false);
    }
    clearAuth();
  }

  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    let detail = "";
    try {
      const parsed = JSON.parse(raw);
      detail = parsed.error || parsed.detail || "";
    } catch {
      /* صفحه‌ی خطای HTML یا متن خام — نادیده گرفته می‌شود */
    }

    let message = detail;
    if (!message) {
      if (res.status === 401) {
        message = "نشست شما منقضی شده است؛ دوباره وارد شوید";
      } else if (res.status === 403) {
        message = "این حساب دسترسی مدیریتی ندارد";
      } else {
        message = "خطا در برقراری ارتباط با سرور (کد " + res.status + ")";
      }
    }

    const error = new Error(message);
    error.status = res.status;
    error.unauthorized = res.status === 401;
    throw error;
  }

  const contentType = res.headers.get("content-type") || "";
  return contentType.includes("application/json") ? res.json() : null;
}

export const CATEGORY_LIST = ["اسپیکر", "هدفون", "آمپلی فایر", "میکروفون", "میکسر", "کابل و اتصالات"];

/* ============================== AUTH ============================== */

export async function adminLogin(phone, password) {
  const data = await request("/auth/admin-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: phone.trim(), password: password.trim() }),
  });
  if (data && data.tokens && data.tokens.access) {
    setAuth({
      access: data.tokens.access,
      refresh: data.tokens.refresh,
      phone: phone.trim(),
    });
  }
  return data;
}

export async function fetchAdminMe() {
  return request("/auth/admin-me");
}

export async function logoutAdmin() {
  const refresh = getRefreshToken();
  try {
    if (refresh) {
      await request("/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
    }
  } catch {
    /* حتی اگر بک‌اند در دسترس نبود، نشست محلی پاک می‌شود */
  } finally {
    clearAuth();
  }
}

/* ============================== PRODUCTS ============================== */

function toNumber(value, fallback) {
  if (value === "" || value === null || value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildProductFormData(payload) {
  const formData = new FormData();
  formData.append("name", payload.name);
  formData.append("category", payload.category);
  formData.append("sku", payload.sku);
  formData.append("price", toNumber(payload.price, 0));
  formData.append("stock", toNumber(payload.stock, 0));
  formData.append("threshold", toNumber(payload.threshold, 5));
  formData.append("rating", toNumber(payload.rating, 5));
  formData.append("description", payload.description || "");
  formData.append("subtitle", payload.subtitle || "");
  formData.append("brand", payload.brand || "");
  formData.append("weight_grams", toNumber(payload.weightGrams, 0));
  formData.append("is_active", payload.isActive === false ? "false" : "true");
  if (payload.specifications) {
    formData.append("specifications", JSON.stringify(payload.specifications));
  }
  // مقدار خالی یعنی پاک کردن تخفیف (oldPrice در بک‌اند حذف می‌شود)
  formData.append(
    "discountPercent",
    payload.discountPercent === undefined || payload.discountPercent === null ? "" : payload.discountPercent,
  );
  formData.append("existingImageUrls", JSON.stringify(payload.keepImageUrls || []));
  (payload.imageFiles || []).forEach((file) => formData.append("images", file));
  if (payload.videoFile) formData.append("video", payload.videoFile);
  if (payload.keepVideoUrl) formData.append("existingVideoUrl", payload.keepVideoUrl);
  return formData;
}

export async function fetchProducts() {
  const res = await request("/products?all=true&include_inactive=true");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createProduct(payload) {
  return request("/products", { method: "POST", body: buildProductFormData(payload) });
}

export async function updateProduct(id, payload) {
  return request("/products/" + id, { method: "PUT", body: buildProductFormData(payload) });
}

export async function deleteProduct(id) {
  return request("/products/" + id, { method: "DELETE" });
}

/** به‌روزرسانی سریع پرچم‌ها یا مشخصات محصول بدون دست زدن به تصاویر/ویدئو */
export async function updateProductSelection(id, patch) {
  return request("/products/" + id + "/select", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function toggleProductFeatured(id, is_featured = null) {
  return request("/products/" + id + "/toggle-featured", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(is_featured !== null ? { is_featured } : {}),
  });
}

export async function batchActionProducts(ids, action, extra = {}) {
  return request("/products/batch-action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, action, ...extra }),
  });
}

/* ============================== PRODUCT VARIANTS ============================== */

export async function fetchProductVariants(productId) {
  const res = await request("/products/" + productId + "/variants");
  return Array.isArray(res) ? res : [];
}

export async function createProductVariant(productId, payload) {
  return request("/products/" + productId + "/variants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateProductVariant(id, payload) {
  return request("/variants/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteProductVariant(id) {
  return request("/variants/" + id, { method: "DELETE" });
}

/* ============================== ORDERS ============================== */

export async function fetchOrders() {
  const res = await request("/orders?all=true");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function updateOrderStatus(id, status) {
  return request("/orders/" + id + "/status", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

/** ویرایش اطلاعات سفارش مانند وضعیت پرداخت، کد رهگیری و روش ارسال */
export async function updateOrderAdmin(code, patch) {
  return request("/orders/" + code, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

/* ============================== CUSTOMERS ============================== */

export async function fetchCustomers() {
  const res = await request("/customers");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function fetchCustomerDetail(id) {
  return request("/customers/" + id);
}

/**
 * اطلاعات کامل پروفایل مشتری (نام، تاریخ تولد، کد ملی، جنسیت، ایمیل، آواتار).
 * بک‌اند مسیر /me?phone= را بدون نیاز به توکن کاربر برمی‌گرداند؛ اگر توکن ادمین فرستاده شود
 * پروفایل خود ادمین برمی‌گردد، بنابراین این درخواست عمداً بدون Authorization ارسال می‌شود.
 */
export async function fetchCustomerGlobalProfile(phone) {
  if (!phone) return null;
  try {
    const data = await request("/me?phone=" + encodeURIComponent(phone), { noAuth: true });
    if (!data) return null;
    if (data.Number && String(data.Number) !== String(phone)) return null;
    return data;
  } catch {
    return null;
  }
}

/** آدرس‌های ثبت‌شدهٔ یک مشتری با شماره تلفن (برای پشتیبان‌گیری وقتی جزئیات مشتری در دسترس نیست) */
export async function fetchCustomerAddressesByPhone(phone) {
  if (!phone) return [];
  try {
    const data = await request("/addresses?phone=" + encodeURIComponent(phone), { noAuth: true });
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** مسدود/رفع مسدود کردن مشتری (ورود او با OTP هم مسدود می‌شود) */
export async function setCustomerBlocked(id, isBlocked) {
  return request("/customers/" + id + "/block", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_blocked: Boolean(isBlocked) }),
  });
}

/** حذف مشتری؛ سوابق سفارش او حذف نمی‌شود و فقط از حساب جدا می‌ماند */
export async function deleteCustomer(id) {
  return request("/customers/" + id, { method: "DELETE" });
}

/* ================== POPULAR SEARCHES (جستجوهای پرطرفدار) ================== */

export async function fetchPopularSearchesAdmin() {
  const res = await request("/admin/popular-searches");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createPopularSearch(payload) {
  return request("/admin/popular-searches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updatePopularSearch(id, payload) {
  return request("/admin/popular-searches/" + id, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deletePopularSearch(id) {
  return request("/admin/popular-searches/" + id, { method: "DELETE" });
}

/* ============================== ARTICLES ============================== */

function buildArticleFormData(payload) {
  const formData = new FormData();
  formData.append("title", payload.title);
  formData.append("excerpt", payload.excerpt || "");
  formData.append("content", payload.content || "");
  formData.append("category", payload.category || "");
  formData.append("author", payload.author || "");
  formData.append("publishedAt", payload.publishedAt || "");
  formData.append("status", payload.status);
  if (payload.coverImageFile) formData.append("coverImage", payload.coverImageFile);
  if (payload.keepCoverImageUrl) formData.append("existingCoverImageUrl", payload.keepCoverImageUrl);
  formData.append("existingVideoUrls", JSON.stringify(payload.keepVideoUrls || []));
  (payload.videoFiles || []).forEach((file) => formData.append("videos", file));
  return formData;
}

export async function fetchArticles() {
  const res = await request("/articles");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createArticle(payload) {
  return request("/articles", { method: "POST", body: buildArticleFormData(payload) });
}

export async function updateArticle(id, payload) {
  return request("/articles/" + id, { method: "PUT", body: buildArticleFormData(payload) });
}

export async function deleteArticle(id) {
  return request("/articles/" + id, { method: "DELETE" });
}

/* ============================== HOME SLIDERS ============================== */

function buildHomeSliderFormData(payload) {
  const formData = new FormData();
  formData.append("title", payload.title || "");
  formData.append("link", payload.link || "");
  formData.append("order", payload.order != null ? payload.order : 0);
  formData.append("active", payload.active ? "true" : "false");
  if (payload.imageFile) formData.append("image", payload.imageFile);
  return formData;
}

export async function fetchHomeSliders() {
  const res = await request("/home/sliders");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createHomeSlider(payload) {
  return request("/home/sliders", { method: "POST", body: buildHomeSliderFormData(payload) });
}

export async function updateHomeSlider(id, payload) {
  return request("/home/sliders/" + id, { method: "PUT", body: buildHomeSliderFormData(payload) });
}

export async function deleteHomeSlider(id) {
  return request("/home/sliders/" + id, { method: "DELETE" });
}

/* ============================== CATEGORY SLIDES ============================== */

function buildCategorySlideFormData(payload) {
  const formData = new FormData();
  formData.append("title", payload.title || "");
  formData.append("category", payload.category || "");
  formData.append("link", payload.link || "");
  formData.append("order", payload.order != null ? payload.order : 0);
  formData.append("active", payload.active ? "true" : "false");
  if (payload.imageFile) formData.append("image", payload.imageFile);
  return formData;
}

export async function fetchCategorySlides() {
  const res = await request("/admin/category-slides");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createCategorySlide(payload) {
  return request("/admin/category-slides", { method: "POST", body: buildCategorySlideFormData(payload) });
}

export async function updateCategorySlide(id, payload) {
  return request("/admin/category-slides/" + id, { method: "PUT", body: buildCategorySlideFormData(payload) });
}

export async function deleteCategorySlide(id) {
  return request("/admin/category-slides/" + id, { method: "DELETE" });
}

/* ================== SECTION SLIDERS (عضویت محصول در ریل بخش‌ها) ================== */

export const SLIDER_SECTIONS = [
  { key: "amazing", label: "شگفت‌انگیزها" },
  { key: "popular", label: "محبوب‌ها" },
];

export async function fetchSectionSliders(section) {
  const query = section ? "?section=" + encodeURIComponent(section) : "";
  const res = await request("/admin/section-sliders" + query);
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createSectionSliderItem(section, productId) {
  return request("/admin/section-sliders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ section, product_id: productId }),
  });
}

export async function updateSectionSliderItem(id, payload) {
  return request("/admin/section-sliders/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteSectionSlider(id) {
  return request("/admin/section-sliders/" + id, { method: "DELETE" });
}

/* ============================== MESSAGES (پیامک) ============================== */

export async function fetchAdminMessages() {
  const res = await request("/admin/messages/list");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function sendAdminMessage(payload) {
  return request("/admin/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminMessage(id) {
  return request("/admin/messages/" + id, { method: "DELETE" });
}

/* ============================== CATEGORIES (دسته‌بندی) ============================== */

export async function fetchAdminCategories() {
  const res = await request("/admin/categories");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createAdminCategory(payload) {
  return request("/admin/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateAdminCategory(id, payload) {
  return request("/admin/categories/" + id, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminCategory(id) {
  return request("/admin/categories/" + id, { method: "DELETE" });
}

/* ============================== REVIEWS (دیدگاه‌ها) ============================== */

export async function fetchAllReviews() {
  const res = await request("/admin/reviews");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function updateReview(id, payload) {
  return request("/admin/reviews/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteReview(id) {
  return request("/admin/reviews/" + id, { method: "DELETE" });
}

/* ============================== QUESTIONS (پرسش و پاسخ) ============================== */

export async function fetchQuestions(params = {}) {
  const query = new URLSearchParams();
  if (params.product) query.set("product", params.product);
  if (params.answered !== undefined && params.answered !== null) query.set("answered", String(params.answered));
  const qs = query.toString();
  const res = await request("/admin/questions" + (qs ? "?" + qs : ""));
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function answerQuestion(id, answerText) {
  return request("/admin/questions/" + id + "/answer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answer_text: answerText }),
  });
}

export async function updateQuestion(id, payload) {
  return request("/admin/questions/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteQuestion(id) {
  return request("/admin/questions/" + id, { method: "DELETE" });
}

export async function deleteAnswer(id) {
  return request("/admin/answers/" + id, { method: "DELETE" });
}

/* ============================== CONTACT MESSAGES ============================== */

export async function fetchContactMessages() {
  const res = await request("/admin/contact-messages");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function updateContactMessage(id, payload) {
  return request("/admin/contact-messages/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteContactMessage(id) {
  return request("/admin/contact-messages/" + id, { method: "DELETE" });
}

/* ============================== BANNERS & SLIDESHOW ============================== */

export async function fetchBanners(type = null, all = true) {
  const params = new URLSearchParams();
  if (type) params.append("type", type);
  if (all) params.append("all", "true");
  const qs = params.toString();
  return request("/banners" + (qs ? "?" + qs : ""));
}

export async function createBanner(payload) {
  const formData = new FormData();
  formData.append("title", payload.title);
  formData.append("subtitle", payload.subtitle || "");
  formData.append("link_url", payload.link_url || "");
  formData.append("banner_type", payload.banner_type || "hero");
  formData.append("display_order", payload.display_order || 0);
  formData.append("is_active", payload.is_active !== undefined ? payload.is_active : true);
  if (payload.imageFile) formData.append("image", payload.imageFile);
  return request("/banners", { method: "POST", body: formData });
}

export async function updateBanner(id, payload) {
  let body;
  if (payload instanceof FormData) {
    body = payload;
  } else {
    const formData = new FormData();
    if (payload.title !== undefined) formData.append("title", payload.title);
    if (payload.subtitle !== undefined) formData.append("subtitle", payload.subtitle);
    if (payload.link_url !== undefined) formData.append("link_url", payload.link_url);
    if (payload.banner_type !== undefined) formData.append("banner_type", payload.banner_type);
    if (payload.display_order !== undefined) formData.append("display_order", payload.display_order);
    if (payload.is_active !== undefined) formData.append("is_active", payload.is_active);
    if (payload.imageFile) formData.append("image", payload.imageFile);
    body = formData;
  }
  return request("/banners/" + id, { method: "PATCH", body });
}

export async function deleteBanner(id) {
  return request("/banners/" + id, { method: "DELETE" });
}

export async function reorderBanners(order) {
  return request("/banners/reorder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order }),
  });
}

/* ============================== SITE SETTINGS ============================== */

export async function fetchSiteSettings() {
  return request("/site-settings");
}

export async function updateSiteSettings(payload) {
  return request("/site-settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/* ============================== FEATURED & SPECIAL PRODUCTS ============================== */

export async function fetchFeaturedProducts(limit = 12) {
  return request("/products/featured?limit=" + limit);
}

export async function fetchSpecialOffers(limit = 12) {
  return request("/products/special-offers?limit=" + limit);
}

/* ============================== DASHBOARD METRICS ============================== */

export async function fetchDashboardMetrics() {
  return request("/admin/dashboard/metrics");
}

/* ============================== COUPONS ============================== */

export async function fetchCoupons() {
  const res = await request("/admin/coupons");
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createCoupon(payload) {
  return request("/admin/coupons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateCoupon(id, payload) {
  return request("/admin/coupons/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteCoupon(id) {
  return request("/admin/coupons/" + id, { method: "DELETE" });
}


/* ============================== ADMIN ACCOUNTS ============================== */

export async function fetchAdmins(search = "") {
  const query = search ? "?search=" + encodeURIComponent(search) : "";
  const res = await request("/admin/admins" + query);
  return Array.isArray(res) ? res : (res && res.results ? res.results : []);
}

export async function createAdmin(payload) {
  return request("/admin/admins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateAdmin(id, payload) {
  return request("/admin/admins/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** حذف دسترسی مدیریتی (حساب کاربر حذف نمی‌شود، فقط مدیر بودنش برداشته می‌شود) */
export async function demoteAdmin(id) {
  return request("/admin/admins/" + id, { method: "DELETE" });
}
