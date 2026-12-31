/**
 * ================================================================
 *  لایه اتصال فروشگاه به بک‌اند Django  (پورت 4000)
 * ================================================================
 *  همه‌ی درخواست‌های فرانت (فروشگاه + کاربر) از همین فایل می‌رود.
 *  - محصولات، دسته‌بندی‌ها و مقالات
 *  - احراز هویت با OTP (ارسال کد + تایید) و توکن JWT
 *  - پروفایل، سفارشات، علاقه‌مندی‌ها و آدرس‌ها
 *  - سبد خرید (لاگین‌شده با توکن / مهمان با X-Session-Key)
 *
 *  سازگار با نسخه‌ی قدیمی و جدید بک‌اند:
 *  اگر بک‌اند توکن یا اندپوینت نداشته باشد، به شیوه‌ی امنِ
 *  جایگزین (localStorage / پارامتر phone) پایین می‌آید.
 * ================================================================
 */
import {
  getAccessToken,
  getRefreshToken,
  setAuth,
  clearAuth,
  getPhone,
  getSessionKey,
  safeStorage,
} from "./auth";
import { refreshAccessToken } from "./authRefresh";

export const API_BASE_URL =
  (typeof window !== "undefined" && window.__API_BASE_URL__) || "/api";

/**
 * تبدیل آدرس رسانه به مسیر هم‌مبدأ.
 * بک‌اند آدرس مطلق (مثلاً http://localhost:4000/media/...) برمی‌گرداند که
 * در پروداکشن یا روی دامنه دیگر تصاویر را می‌شکند؛ این تابع لوکال/بی‌هم‌مبدأ را
 * به مسیر نسبی تبدیل می‌کند تا همیشه از همان دامنه‌ای که سایت روی آن باز شده سرو شود.
 */
export function mediaUrl(url) {
  if (!url) return "";
  const raw = String(url).trim();
  if (/^data:/i.test(raw)) return raw;
  if (raw.startsWith("/")) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.pathname) return parsed.pathname + parsed.search;
    return raw;
  } catch {
    return raw;
  }
}

/* ------------------------------ helpers ------------------------------ */

function getHeaders({ auth = true, guest = false, json = true, form = false }) {
  const headers = {};
  if (json && !form) headers["Content-Type"] = "application/json";
  if (auth && getAccessToken()) headers["Authorization"] = "Bearer " + getAccessToken();
  if (guest) headers["X-Session-Key"] = getSessionKey();
  return headers;
}

/* ------------------------------ request ------------------------------ */

/** پیام‌هایی که یعنی حساب کاربری توسط ادمین مسدود شده است. */
const REQUEST_TIMEOUT_MS = 20000;
const TIMEOUT_MESSAGE = "پاسخ‌گویی سرور طولانی شد؛ دوباره تلاش کنید";

const BLOCKED_MARKERS = ["مسدود شده", "مسدودسازی", "user_inactive"];

function isBlockedError(status, message) {
  if (!message) return false;
  if (status !== 401 && status !== 403) return false;
  return BLOCKED_MARKERS.some((marker) => message.includes(marker));
}

async function request(path, options = {}) {
  const { method = "GET", body, auth = true, guest = false, form = false } = options;
  const retryable = typeof AbortController === "function";
  const controller = retryable ? new AbortController() : null;
  let timedOut = false;
  // بدون timeout، روی اینترنت ضعیف موبایل لودر تا ابد می‌چرخد
  const timer = controller
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, REQUEST_TIMEOUT_MS)
    : null;

  const doFetch = (signal) =>
    fetch(API_BASE_URL + path, {
      method,
      headers: getHeaders({ auth, guest, form }),
      body: form ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });

  let res;
  const doFetchOnce = () => doFetch(retryable ? controller.signal : undefined);
  try {
    res = await doFetchOnce();
  } catch (networkErr) {
    if (networkErr && networkErr.name === "AbortError") {
      clearTimeout(timer);
      throw timedOut ? new Error(TIMEOUT_MESSAGE) : networkErr;
    }
    if (method === "GET" || method === "HEAD") {
      // کانکشن keep-alive کهنه ممکن است بسته شود؛ یک بار با سوکت تازه دوباره تلاش می‌کنیم
      await new Promise((r) => setTimeout(r, 400));
      try {
        res = await doFetchOnce();
      } catch (retryErr) {
        throw new Error("خطا در ارتباط با سرور؛ از روشن بودن بکاند مطمئن شوید", { cause: retryErr });
      }
    } else {
      throw new Error("خطا در ارتباط با سرور؛ از روشن بودن بکاند مطمئن شوید", { cause: networkErr });
    }
  }

  // در صورت منقضی شدن توکن، یک بار ریفرش و تلاش دوباره
  // (فقط برای درخواست‌های احراز‌شده‌ی کاربری که توکن دارد)
  if (res.status === 401 && auth && getAccessToken() && getRefreshToken()) {
    const refreshed = await refreshAccessToken(API_BASE_URL);
    if (refreshed) {
      res = await doFetch(retryable ? controller.signal : undefined);
    }
  }

  clearTimeout(timer);

  if (!res.ok && res.status >= 400) {
    const raw = await res.text().catch(() => "");
    let detail = "";
    try {
      const parsed = JSON.parse(raw);
      detail = parsed.error || parsed.detail || "";
    } catch {
      /* صفحه‌ی خطای HTML یا متن خام — نادیده گرفته می‌شود */
    }
    const err = new Error(detail || "خطا در برقراری ارتباط با سرور (کد " + res.status + ")");
    err.status = res.status;
    // حساب مسدود: نشست کاربر بسته می‌شود تا با همان شماره دوباره وارد نشود
    if (getAccessToken() && isBlockedError(res.status, detail)) {
      clearAuth();
      err.blocked = true;
    }
    throw err;
  }

  const contentType = res.headers.get("content-type") || "";
  return contentType.includes("application/json") ? res.json() : null;
}

/* ------------------------------ GET cache (instant navigation) ------------------------------ */
/**
 * کش کوتاه‌مدت پاسخ‌های GET عمومی (محصولات، دسته‌بندی‌ها، اسلایدرها، دیدگاه‌ها و ...)
 * تا جابه‌جایی بین صفحه‌ها بدون انتظار برای شبکه و بدون درخواست تکراری انجام شود.
 * داده‌های حساب کاربری (سبد، پروفایل، سفارش‌ها، پیام‌ها) هرگز اینجا کش نمی‌شوند.
 */
const responseCache = new Map();
const inflightRequests = new Map();

export function invalidateApiCache(prefix = "") {
  if (!prefix) {
    responseCache.clear();
    inflightRequests.clear();
    return;
  }
  for (const key of [...responseCache.keys()]) {
    if (key.includes(prefix)) responseCache.delete(key);
  }
  for (const key of [...inflightRequests.keys()]) {
    if (key.includes(prefix)) inflightRequests.delete(key);
  }
}

async function cachedRequest(path, options = {}, ttlMs = 60_000) {
  const key = (options.auth === false ? "g:" : "a:") + path;
  const now = Date.now();
  const hit = responseCache.get(key);
  if (hit && hit.expires > now) return hit.data;
  if (inflightRequests.has(key)) return inflightRequests.get(key);
  const promise = request(path, options)
    .then((data) => {
      responseCache.set(key, { data, expires: Date.now() + ttlMs });
      return data;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });
  inflightRequests.set(key, promise);
  return promise;
}

/* ------------------------------ products ------------------------------ */

/**
 * بخش‌های ویژه‌ی که ادمین محصولات را دستی به آن‌ها اضافه می‌کند.
 * key: کلید مورد استفاده در فرانت | label: عنوان فارسی | flag: فیلد بک‌اند
 * query: نام پارامتر فیلتر در API
 */
export const PRODUCT_SECTIONS = [
  { key: "amazing", label: "شگفت‌انگیزها", flag: "Empressive", query: "featured" },
  { key: "popular", label: "محبوب‌ترین‌ها", flag: "is_popular", query: "popular" },
  { key: "trending", label: "ترند‌ترین‌ها", flag: "is_trending", query: "trending" },
  { key: "best_seller", label: "پرفروش‌ترین‌ها", flag: "is_best_seller", query: "best_seller" },
];

export const PRODUCT_SECTION_MAP = Object.fromEntries(
  PRODUCT_SECTIONS.map((s) => [s.key, s]),
);

// تبدیل محصول بک‌اند به شکل مورد انتظار کارت‌های فروشگاه
function mapProduct(p) {
  const price = Number(p.price) || 0;
  const flag = (name) => p[name] === true;
  const featured = p.Empressive !== undefined ? p.Empressive === true : flag("is_featured");
  return {
    id: p.id,
    title: p.title || p.name || "",
    subtitle: p.subtitle || p.category || "",
    description: p.description || "",
    category: p.category || "",
    sku: p.sku || "",
    price,
    oldPrice: Number(p.oldPrice) || price,
    discount: Number(p.discount) || 0,
    rating: Number(p.rating) || 0,
    Empressive: featured,
    is_featured: featured,
    is_popular: flag("is_popular"),
    is_trending: flag("is_trending"),
    is_best_seller: flag("is_best_seller"),
    stock: p.stock,
    image:
      mediaUrl(
        (Array.isArray(p.images) && p.images.length > 0 && p.images[0].url) || p.image || "",
      ),
    images: (Array.isArray(p.images) ? p.images : []).map((img) =>
      img && typeof img === "object" ? { ...img, url: mediaUrl(img.url) } : img,
    ),
    video: p.video && p.video.url ? { ...p.video, url: mediaUrl(p.video.url) } : p.video || null,
  };
}

export async function fetchProducts(params = {}) {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.search) query.set("search", params.search);
  if (params.featured) query.set("featured", "true");
  if (params.popular) query.set("popular", "true");
  if (params.trending) query.set("trending", "true");
  if (params.best_seller || params.bestSeller) query.set("best_seller", "true");
  // فیلتر یکپارچه‌ی بخش ویژه (مثلاً { section: "trending" })
  if (params.section && PRODUCT_SECTION_MAP[params.section]) {
    query.set(PRODUCT_SECTION_MAP[params.section].query, "true");
  }
  if (params.brand) query.set("brand", params.brand);
  if (params.minPrice != null && params.minPrice !== "") query.set("min_price", String(params.minPrice));
  if (params.maxPrice != null && params.maxPrice !== "") query.set("max_price", String(params.maxPrice));
  if (params.sort) query.set("sort", params.sort);
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  const data = await cachedRequest("/products" + (qs ? "?" + qs : ""), {}, 120_000);
  const list = Array.isArray(data) ? data : (data && Array.isArray(data.results) ? data.results : []);
  return list.map(mapProduct);
}

export async function fetchProduct(id) {
  const data = await cachedRequest("/products/" + id, {}, 60_000);
  return data ? mapProduct(data) : null;
}

export async function fetchCategories() {
  // درخت کامل دسته‌های اصلی: شامل id، نام، ترتیب و زیردسته‌ها برای مگامنو
  const data = await cachedRequest("/categories?full=true&parent_only=true", {}, 300_000);
  return Array.isArray(data) ? data : [];
}

/* ------------------------------ search suggestions ------------------------------ */

export async function fetchPopularSearches(limit = 10) {
  const data = await cachedRequest("/popular-searches?limit=" + limit, {}, 60_000);
  return Array.isArray(data) ? data : [];
}

export async function recordSearch(term) {
  if (!term) return null;
  return request("/search/record", { method: "POST", body: { term } });
}

/* ------------------------------ reviews ------------------------------ */

export async function fetchProductReviews(productId) {
  const data = await cachedRequest("/products/" + productId + "/reviews", {}, 30_000);
  // سازگاری با هر دو ساختار بک‌اند:
  // جدید: { average_rating, total_reviews, distribution, reviews: [...] }
  // قدیمی: { count, results: [...] }
  if (Array.isArray(data)) {
    return { results: data, count: data.length, average: null };
  }
  if (!data || typeof data !== "object") {
    return { results: [], count: 0, average: null };
  }
  const results = Array.isArray(data.reviews)
    ? data.reviews
    : Array.isArray(data.results)
      ? data.results
      : [];
  const count = Number(data.total_reviews ?? data.count);
  const average = Number(data.average_rating);
  return {
    results,
    count: Number.isFinite(count) ? count : results.length,
    average: Number.isFinite(average) && data.average_rating !== null && data.average_rating !== undefined
      ? average
      : null,
  };
}

export async function addProductReview(productId, payload) {
  const body = { ...payload };
  // بک‌اند جدید نام نویسنده را user_name و بک‌اند قدیمی name می‌خواند
  if (body.name && !body.user_name) body.user_name = body.name;
  if (body.user_name && !body.name) body.name = body.user_name;
  const result = await request("/products/" + productId + "/reviews", { method: "POST", body });
  invalidateApiCache("/products");
  return result;
}

/* ------------------------------ questions (پرسش و پاسخ) ------------------------------ */

export async function fetchProductQuestions(productId) {
  const data = await cachedRequest("/products/" + productId + "/questions", {}, 30_000);
  const list = Array.isArray(data)
    ? data
    : data && Array.isArray(data.results)
      ? data.results
      : [];
  return list.map((q) => ({
    ...q,
    user_name: q.user_name || q.author || q.name || "کاربر",
    question_text: q.question_text || q.text || q.question || "",
    answers: Array.isArray(q.answers) ? q.answers : [],
  }));
}

export async function addProductQuestion(productId, payload) {
  const body = { question_text: String(payload.question_text || payload.text || "").trim() };
  const userName = String(payload.user_name || payload.name || "").trim();
  if (userName) {
    body.user_name = userName;
    body.name = userName;
  }
  const result = await request("/products/" + productId + "/questions", { method: "POST", body });
  invalidateApiCache("/products/" + productId + "/questions");
  return result;
}

export async function addQuestionAnswer(questionId, payload) {
  const body = { answer_text: String(payload.answer_text || payload.text || "").trim() };
  const userName = String(payload.user_name || payload.name || "").trim();
  if (userName) body.user_name = userName;
  const result = await request("/questions/" + questionId + "/answers", { method: "POST", body });
  invalidateApiCache("/products");
  return result;
}

/* ------------------------------ articles ------------------------------ */

function mapArticle(a) {
  return {
    id: a.id,
    title: a.title || "",
    excerpt: a.excerpt || "",
    content: a.content || "",
    category: a.category || "",
    author: a.author || "",
    publishedAt: a.publishedAt || "",
    status: a.status || "",
    coverImage: mediaUrl(a.coverImage && a.coverImage.url ? a.coverImage.url : ""),
    videos: (Array.isArray(a.videos) ? a.videos : []).map((v) =>
      v && typeof v === "object" ? { ...v, url: mediaUrl(v.url) } : v,
    ),
  };
}

export async function fetchArticles() {
  const data = await cachedRequest("/articles", {}, 180_000);
  return Array.isArray(data) ? data.map(mapArticle) : [];
}

export async function fetchArticle(id) {
  const data = await cachedRequest("/articles/" + id, {}, 180_000);
  return data ? mapArticle(data) : null;
}

/* ------------------------------ auth (OTP + JWT) ------------------------------ */

export async function sendOtpCode(phone) {
  return request("/auth/send-code", { method: "POST", auth: false, body: { phone } });
}

export async function verifyOtpCode(phone, code, sessionKey) {
  const body = { phone, code };
  if (sessionKey) body.session_key = sessionKey;
  const res = await request("/auth/verify-code", { method: "POST", auth: false, body });

  // بک‌اند جدید: توکن JWT + پروفایل
  if (res && res.tokens) {
    setAuth({
      access: res.tokens.access,
      refresh: res.tokens.refresh,
      phone: res.customer && res.customer.phone ? res.customer.phone : phone,
    });
    return res;
  }
  // بک‌اند قدیمی: فقط پروفایل (بدون توکن) → حالت توسعه
  if (res && res.success) {
    setAuth({ phone: res.customer && res.customer.phone ? res.customer.phone : phone });
    return res;
  }
  return res;
}

/* ------------------------------ profile / orders / favorites / addresses ------------------------------ */

// بک‌اند قدیمی (بدون توکن) شماره موبایل هم ارسال می‌شود
export async function getProfile() {
  const qs = "?phone=" + encodeURIComponent(getPhone() || "");
  const data = await request("/me" + qs);
  return data || {};
}

export async function updateProfile(payload) {
  return request("/me", { method: "PUT", body: payload });
}

export async function getMyOrders() {
  const data = await request("/me/orders");
  return (
    data || {
      InProgress: [],
      Delivered: [],
      Returned: [],
      Canceled: [],
    }
  );
}

/** اطلاعات عمومی فروشگاه برای سربرگ فاکتور و صفحات عمومی */
export async function getSiteSettings() {
  try {
    return (await cachedRequest("/site-settings", { guest: true }, 300_000)) || null;
  } catch {
    return null;
  }
}

/** دریافت سفارش با کد پیگیری؛ برای صفحهٔ استعلام فاکتور (با شمارهٔ خریدار) */
export async function getOrderByCode(code, phone) {
  const qs = phone ? "?phone=" + encodeURIComponent(phone) : "";
  return request(`/orders/${encodeURIComponent(code)}${qs}`, { guest: true });
}

export async function getFavorites() {
  const qs = "?phone=" + encodeURIComponent(getPhone() || "");
  const data = await request("/favorites" + qs);
  return Array.isArray(data) ? data.map(mapProduct) : [];
}

export async function addFavorite(productId) {
  const qs = "?phone=" + encodeURIComponent(getPhone() || "");
  return request("/favorites/" + productId + qs, { method: "POST" });
}

export async function removeFavorite(productId) {
  const qs = "?phone=" + encodeURIComponent(getPhone() || "");
  return request("/favorites/" + productId + qs, { method: "DELETE" });
}

export async function fetchHomeSliders() {
  const data = await cachedRequest("/home/sliders?active=1", {}, 180_000);
  return Array.isArray(data) ? data : [];
}

export async function fetchHomeCategorySlides() {
  const data = await cachedRequest("/home/category-slides?active=1", {}, 180_000);
  return Array.isArray(data) ? data : [];
}

export async function fetchSectionSliders(section) {
  const query = "/section-sliders" + (section ? "?section=" + encodeURIComponent(section) : "");
  const data = await cachedRequest(query, {}, 120_000);
  return Array.isArray(data) ? data : [];
}

// ریل‌های شگفت‌انگیز/محبوب از عضویت اسلایدر می‌آیند، نه از پرچم‌های محصول.
export const SLIDER_BACKED_SECTIONS = ["amazing", "popular"];

export async function fetchSectionSliderProducts(section, limit) {
  if (!SLIDER_BACKED_SECTIONS.includes(section)) {
    const data = await fetchProducts({ section, limit });
    return Array.isArray(data) ? data : [];
  }
  const rows = await fetchSectionSliders(section);
  const products = rows.map((row) => row.product).filter(Boolean).map(mapProduct);
  return limit ? products.slice(0, limit) : products;
}

function addressPhoneQuery() {
  if (getAccessToken()) return "";
  const phone = getPhone();
  return phone ? "?phone=" + encodeURIComponent(phone) : "";
}

export async function getAddresses() {
  const data = await request("/addresses" + addressPhoneQuery(), { guest: true });
  return Array.isArray(data) ? data : [];
}

export async function addAddress(payload) {
  const body = getAccessToken() ? payload : { ...payload, phone: getPhone() };
  return request("/addresses" + addressPhoneQuery(), {
    method: "POST",
    body,
    guest: true,
  });
}

export async function setDefaultAddress(id) {
  return request("/addresses/" + id + addressPhoneQuery(), { method: "PATCH", guest: true });
}

export async function deleteAddress(id) {
  return request("/addresses/" + id + addressPhoneQuery(), { method: "DELETE", guest: true });
}

/* ------------------------------ cart ------------------------------ */

export async function getCart() {
  try {
    return await request("/cart", { guest: true });
  } catch (err) {
    if (err.status === 404 || err.status === 405) return readLocalCart();
    throw err;
  }
}

export async function addCartItem(productId, quantity = 1, price, title, image) {
  try {
    return await request("/cart/items", {
      method: "POST",
      guest: true,
      body: { product_id: productId, quantity },
    });
  } catch (err) {
    if (err.status === 404 || err.status === 405) {
      return addLocalItem({ product_id: productId, quantity, price, title, image });
    }
    throw err;
  }
}

export async function updateCartItem(productId, quantity) {
  try {
    return await request("/cart/items/" + productId, {
      method: "PATCH",
      guest: true,
      body: { quantity },
    });
  } catch (err) {
    if (err.status === 404 || err.status === 405) return setLocalQuantity(productId, quantity);
    throw err;
  }
}

export async function removeCartItem(productId) {
  try {
    return await request("/cart/items/" + productId, { method: "DELETE", guest: true });
  } catch (err) {
    if (err.status === 404 || err.status === 405) return removeLocalItem(productId);
    throw err;
  }
}

export async function checkoutCart(payload) {
  return request("/cart/checkout", { method: "POST", guest: true, body: payload });
}

/** اعمال کد تخفیفِ ساخته‌شده در پنل ادمین روی سبد خرید */
export async function applyCartCoupon(code) {
  return request("/cart/coupon", {
    method: "POST",
    guest: true,
    body: { code: String(code || "").trim() },
  });
}

/** حذف کد تخفیف از سبد خرید */
export async function removeCartCoupon() {
  return request("/cart/coupon", { method: "DELETE", guest: true });
}

/* ------------------------------ messages (پیامک از ادمین) ------------------------------ */

export async function getMyMessages() {
  const phone = getPhone();
  const data = await request("/messages" + (phone ? `?phone=${encodeURIComponent(phone)}` : ""), {
    auth: true,
    guest: true,
  });
  const list = Array.isArray(data) ? data : (data && Array.isArray(data.results) ? data.results : []);
  // بک‌اند جدید پیام‌ها را با «message/read» و بخش قدیمی با «text/is_read»
  // برمی‌گرداند؛ اینجا هر دو شکل به یک خروجی یکسان تبدیل می‌شود.
  return list.map((item) => {
    const isRead = item.is_read !== undefined ? item.is_read : item.read;
    const text = item.message !== undefined ? item.message : item.text;
    return {
      ...item,
      text: text || "",
      message: text || "",
      is_read: isRead !== undefined ? Boolean(isRead) : false,
    };
  });
}

export async function markMessageRead(id) {
  return request("/messages/" + id + "/read", { method: "PATCH", auth: true, guest: true, body: { read: true } });
}

/* ------------------------------ local cart fallback ------------------------------ */

const LOCAL_CART_KEY = "avay_local_cart";

function readLocalCartRaw() {
  try {
    const parsed = JSON.parse(safeStorage.get(LOCAL_CART_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCart(items) {
  safeStorage.set(LOCAL_CART_KEY, JSON.stringify(items));
}

function readLocalCart() {
  const items = readLocalCartRaw();
  return {
    id: null,
    total_items: items.reduce((s, i) => s + i.quantity, 0),
    total_price: items.reduce((s, i) => s + i.quantity * (Number(i.price) || 0), 0),
    items: items.map((i) => ({
      id: i.product_id,
      product_id: i.product_id,
      name: i.title,
      price: Number(i.price) || 0,
      quantity: i.quantity,
      subtotal: i.quantity * (Number(i.price) || 0),
      image: i.image,
      stock: i.stock,
    })),
    isLocal: true,
  };
}

function addLocalItem({ product_id, quantity, price, title, image, stock }) {
  const items = readLocalCartRaw();
  const found = items.find((i) => i.product_id === product_id);
  if (found) found.quantity += quantity;
  else items.push({ product_id, quantity, price, title, image, stock });
  writeLocalCart(items);
  return readLocalCart();
}

function setLocalQuantity(productId, quantity) {
  const items = readLocalCartRaw();
  if (quantity <= 0) return removeLocalItem(productId);
  const found = items.find((i) => i.product_id === productId);
  if (found) found.quantity = quantity;
  writeLocalCart(items);
  return readLocalCart();
}

function removeLocalItem(productId) {
  writeLocalCart(readLocalCartRaw().filter((i) => i.product_id !== productId));
  return readLocalCart();
}