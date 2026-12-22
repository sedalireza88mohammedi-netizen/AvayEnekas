/**
 * بارگذاری تنبل صفحه‌ها + پیش‌بارگذاری هوشمند
 * ---------------------------------------------------------------
 * همهٔ صفحه‌ها با code-splitting جدا شده‌اند تا بار اول سریع باز شود؛
 * اما به‌محض فراغت مرورگر (یا عبور موس روی لینک‌ها) فایل صفحه‌ها
 * از قبل دانلود می‌شود تا کلیک روی منوها بدون هیچ تأخیری صفحه را عوض کند.
 */

export const ROUTE_IMPORTS = {
  home: () => import("./Components/Home/Home"),
  login: () => import("./LoggIn/Login"),
  products: () => import("./Components/AllProductList/AllProductList"),
  cart: () => import("./Components/Cart/Cart"),
  profile: () => import("./Components/Profile/Profile"),
  admin: () => import("./Components/AdminPannel/AdminPannel"),
  product: () => import("./Components/ProductDeatelse/ProductDeatelse"),
  article: () => import("./Components/Articles/ArticleDeatelse"),
  verifyInvoice: () => import("./Components/Invoice/VerifyInvoice"),
  categories: () => import("./Components/Categories/Categories"),
  amazing: () => import("./Components/Events/SectionAmazing/SectionAmazing"),
  popular: () => import("./Components/Events/SectionPopular/SectionPopular"),
  trending: () => import("./Components/Events/SectionTrending/SectionTrending"),
  bestSeller: () => import("./Components/Events/SectionBestSeller/SectionBestSeller"),
};

const loaded = new Set();

function load(key) {
  if (loaded.has(key)) return;
  loaded.add(key);
  const importer = ROUTE_IMPORTS[key];
  if (!importer) return;
  Promise.resolve(importer()).catch(() => {
    // اگر پیش‌بارگذاری به هر دلیلی شکست خورد، مسیر lazy معمولی خودش دوباره تلاش می‌کند
    loaded.delete(key);
  });
}

/** پیش‌بارگذاری صفحهٔ متناظر با یک مسیر (برای hover/focus روی لینک‌ها) */
export function preloadRoute(to) {
  const path = String(to || "").split(/[?#]/)[0].toLowerCase();
  if (!path || path === "/") return load("home");
  if (path.startsWith("/login")) return load("login");
  if (path.startsWith("/allproductlist") || path.startsWith("/products")) return load("products");
  if (path.startsWith("/cart")) return load("cart");
  if (path.startsWith("/profile")) return load("profile");
  if (path.startsWith("/admin")) return load("admin");
  if (path.startsWith("/product")) return load("product");
  if (path.startsWith("/article")) return load("article");
  if (path.startsWith("/verifyinvoice")) return load("verifyInvoice");
  if (path.startsWith("/categories") || path.startsWith("/catagoryes")) return load("categories");
  if (path.startsWith("/sections/amazing")) return load("amazing");
  if (path.startsWith("/sections/popular")) return load("popular");
  if (path.startsWith("/sections/trending")) return load("trending");
  if (path.startsWith("/sections/bestseller")) return load("bestSeller");
  return undefined;
}

let allStarted = false;

/** پیش‌بارگذاری همهٔ صفحه‌ها در زمان بیکاری مرورگر (بدون رقابت با بار اول) */
export function preloadAllRoutes() {
  if (allStarted) return;
  allStarted = true;
  const keys = Object.keys(ROUTE_IMPORTS);
  const run = () => {
    // صفحه‌های پرکاربرد اول، سپس بقیه با فاصله‌های کوتاه
    const order = [
      "home", "products", "cart", "profile", "product", "categories",
      "amazing", "popular", "trending", "bestSeller", "login", "article",
      "verifyInvoice", "admin",
    ];
    order.forEach((key, index) => {
      if (!keys.includes(key)) return;
      window.setTimeout(() => load(key), index * 120);
    });
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 1500 });
  } else {
    window.setTimeout(run, 400);
  }
}
