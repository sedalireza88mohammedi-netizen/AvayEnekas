import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import "./Menu.css";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBars, faBell, faBurst, faCartShopping, faClockRotateLeft, faFire, faHeart, faHome, faSearch, faSun, faTrash, faUser, faUserTie } from '@fortawesome/free-solid-svg-icons';
import { isLoggedIn as checkLogin } from '../../auth';
import { useAuthSync } from '../../useSeo';
import { fetchProducts, fetchPopularSearches, fetchCategories, fetchSectionSliderProducts, getProfile } from '../../api';
import { getSearchHistory, saveSearch, clearSearchHistory } from '../../searchHistory';
import { useCartStore } from '../../cartStore';
import { preloadRoute } from '../../routePreload';
import SafeImg from '../../SafeImg';

const CATEGORY_DATA = {
  Band: {
    title: "باند",
    columns: [
      {
        title: "انتخاب باند",
        items: ["بلندگو اکتیو", "بلندگو پسیو", "ساب ووفر", "اسپیکر مانیتور", "اسپیکر دیواری", "اسپیکر سقفی", "اسپیکر ستونی", "اسپیکر شیپوری و هورن"],
      },
      {
        title: "باند براساس قیمت",
        items: ["باند تا 100 میلیون", "باند تا 200 میلیون", "باند تا 300 میلیون"],
      },
    ],
  },
  MicSer: {
    title: "میکسر",
    columns: [
      {
        title: "انتخاب میکسر",
        items: ["میکسر دیجیتال", "میکسر آنالوگ", "پاور میکسر", "ماتریکس دیجیتال"],
      },
      {
        title: "نوع میکسر",
        items: ["میکروفون ارزان", "میکروفون حرفه‌ای", "میکروفون بی‌سیم"],
      },
    ],
  },
  AmpilyFire: {
    title: "آمپلی فایر",
    columns: [
      {
        title: "انتخاب آمپلی فایر",
        items: ["آمپلی فایر اهمی", "آمپلی فایر ولتی و اهمی", "اکو آمپلی فایر", "آمپلی فایر پیجینگ"],
      },
    ],
  },
  Mic: {
    title: "میکروفون",
    columns: [
      { title: "میکروفون دستی", items: ["بی سیم", "با سیم", "رو میزی"] },
      { title: "یقه ای", items: ["بی سیم", "با سیم", "گیشه ای"] },
      { title: "هدمیک", items: ["بی سیم", "با سیم"] },
      { title: "استودیویی", items: ["بی سیم", "با سیم"] },
    ],
  },
};

const HOT_KEYWORDS = ["باند", "میکروفون", "هدفون", "آمپلی فایر", "میکسر", "کابل XLR"];

// زیرمجموعه‌های پیشنهادی برای دسته‌هایی که در دیتابیس هنوز زیرمجموعه‌ای ندارند
const CURATED_SUBGROUPS = {
  "اسپیکر": [
    "بلندگو اکتیو", "بلندگو پسیو", "اسپیکر مانیتورینگ", "اسپیکر دیواری",
    "اسپیکر سقفی", "اسپیکر ستونی", "اسپیکر شیپوری و هورن", "ساب ووفر",
  ],
  "هدفون": [
    "هدفون بی‌سیم", "هدفون با سیم", "هدفون مانیتورینگ", "هدفون استودیویی",
    "هدست گیمینگ", "هندزفری و ایرپاد", "هدست حرفه‌ای",
  ],
  "میکروفون": [
    "میکروفون دستی", "میکروفون یقه‌ای", "میکروفون هدمیک", "میکروفون استودیویی",
    "میکروفون بی‌سیم", "میکروفون حرفه‌ای",
  ],
  "میکسر": [
    "میکسر دیجیتال", "میکسر آنالوگ", "پاور میکسر", "میکسر رومیزی",
  ],
  "کابل و اتصالات": [
    "کابل XLR", "کابل TRS", "کابل اسپیکر", "کابل رابط", "کابل HDMI",
    "کابل برق", "آداپتور و داینامیک",
  ],
  "آمپلی فایر": [
    "آمپلی فایر اهمی", "آمپلی فایر ولتی و اهمی", "آمپلی فایر پیجینگ",
    "آمپلی فایر تیوبی", "اکو آمپلی فایر",
  ],
};

// یکسان‌سازی نام دسته‌ها (نیم‌فاصله، عربی/فارسی ی و ک، فاصله‌های اضافه)
const normalizeCategoryName = (name) =>
  String(name || "")
    .replace(/[\u200c\u200f\u200e]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .trim();

const CURATED_SUBGROUPS_INDEX = new Map(
  Object.keys(CURATED_SUBGROUPS).map((name) => [normalizeCategoryName(name), CURATED_SUBGROUPS[name]])
);

const CATEGORY_KEYWORDS = [
  { test: /کابل|اتصال/, items: ["کابل XLR", "کابل TRS", "کابل اسپیکر", "کابل رابط", "کابل HDMI", "کابل برق", "آداپتور و داینامیک"] },
  { test: /پایه/, items: ["پایه باند", "پایه اسپیکر", "پایه میکسر", "استند و براکت"] },
  { test: /میکسر/, items: ["میکسر دیجیتال", "میکسر آنالوگ", "پاور میکسر", "میکسر رومیزی"] },
  { test: /میکروفون/, items: ["میکروفون دستی", "میکروفون یقه‌ای", "میکروفون هدمیک", "میکروفون استودیویی", "میکروفون بی‌سیم", "میکروفون حرفه‌ای"] },
  { test: /هدفون|مانیتورینگ/, items: ["هدفون بی‌سیم", "هدفون با سیم", "هدفون مانیتورینگ", "هدفون استودیویی", "هدست گیمینگ", "هندزفری و ایرپاد", "هدست حرفه‌ای"] },
  { test: /اسپیکر|باند|بلندگو/, items: ["بلندگو اکتیو", "بلندگو پسیو", "ساب ووفر", "اسپیکر مانیتور", "اسپیکر دیواری", "اسپیکر سقفی", "اسپیکر ستونی", "اسپیکر شیپوری و هورن"] },
  { test: /آمپلی|پاور/, items: ["آمپلی فایر اهمی", "آمپلی فایر ولتی و اهمی", "آمپلی فایر پیجینگ", "آمپلی فایر تیوبی", "اکو آمپلی فایر"] },
  { test: /استودیو|پادکست|ضبط/, items: ["میکروفون استودیویی", "اسپیکر مانیتور", "هدفون استودیویی", "تجهیزات ضبط و پادکست", "پایه و آویز استودیویی"] },
  { test: /نورپردازی|افکت|صحنه/, items: ["نورپردازی صحنه", "افکت و دود", "پروژکتور و گوبو", "استروب و لیزر"] },
  { test: /پیجینگ|صوت عمومی/, items: ["تقویت‌کننده پیجینگ", "بلندگو سقفی", "میکروفون پیجینگ", "زون و کنترلر"] },
];

const curatedSubgroupsFor = (name) => {
  const normalized = normalizeCategoryName(name);
  const byName = CURATED_SUBGROUPS_INDEX.get(normalized);
  if (byName) return byName;
  const match = CATEGORY_KEYWORDS.find((entry) => entry.test.test(normalized));
  return match ? match.items : [];
};

const toPersianDigits = (num) =>
  num.toString().replace(/\d/g, (x) => '۰۱۲۳۴۵۶۷۸۹'[x]);

const formatPrice = (price) =>
  toPersianDigits(price.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','));

function Menu({ isCart }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState("__all__");
  const closeTimer = useRef(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false); // برای سایه‌ی هدر
  const [navHidden, setNavHidden] = useState(false); // برای باز/بسته شدن ردیف دسته‌بندی‌ها
  const [query, setQuery] = useState("");
  const [loggedIn, setLoggedIn] = useState(checkLogin());
  const { cartCount, refreshCart, unreadCount, refreshMessages } = useCartStore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [categories, setCategories] = useState(null);

  // --- جستجوی زنده (سبک دیجی‌کالا) ---
  const [searchOpen, setSearchOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchWrapRef = useRef(null);
  const megaRef = useRef(null);
  const [popular, setPopular] = useState([]);
  const [history, setHistory] = useState(getSearchHistory());

  useAuthSync(useCallback(() => setLoggedIn(checkLogin()), []));

  // بارگذاری جستجوهای پرطرفدار از بک‌اند
  useEffect(() => {
    fetchPopularSearches(10)
      .then((data) => {
        const terms = (Array.isArray(data) ? data : [])
          .map((d) => d.term)
          .filter(Boolean);
        if (terms.length) setPopular(terms);
      })
      .catch(() => { });
  }, []);

  // دسته‌بندی‌ها از بک‌اند برای مگامنو
  useEffect(() => {
    let active = true;
    fetchCategories()
      .then((data) => { if (active) setCategories(Array.isArray(data) && data.length ? data : null); })
      .catch(() => { if (active) setCategories(null); });
    return () => { active = false; };
  }, []);

  // گیت پنل ادمین: فقط وقتی نام کاربری پروفایل با مقدار مدیر برابر باشد
  useEffect(() => {
    if (!loggedIn) { setIsAdmin(false); return; }
    let active = true;
    getProfile()
      .then((p) => {
        if (!active) return;
        // پرچم مدیریت فقط از بک‌اند می‌آید
        setIsAdmin(Boolean(p && p.IsAdmin));
      })
      .catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, [loggedIn, location.pathname]);

  // ساختار مگامنو: از بک‌اند و در صورت نبود، fallback به داده‌ی ثابت
  const menuCategories = useMemo(() => {
    if (categories) {
      return categories
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((c) => {
          const dbSubgroups = (Array.isArray(c.subgroups) ? c.subgroups : [])
            .map((s) => (typeof s === "string" ? s : s && (s.name || s.title)))
            .filter(Boolean);
          const subgroups = dbSubgroups.length
            ? dbSubgroups
            : curatedSubgroupsFor(c.name);
          return { key: "cat-" + c.id, title: c.name, subgroups };
        });
    }
    return Object.keys(CATEGORY_DATA).map((k) => ({
      key: k,
      title: CATEGORY_DATA[k].title,
      subgroups: CATEGORY_DATA[k].columns.flatMap((col) => col.items || []),
    }));
  }, [categories]);

  // ردیف دسته‌بندی‌ها موقع اسکرول به پایین بسته و موقع اسکرول به بالا باز می‌شود.
  // با یک آستانه (buffer) کار می‌کند تا نوسانات ریز اسکرول (که باعث گیرکردن/پرش
  // منو در بعضی اندازه‌های صفحه می‌شد) دیگر باعث تعویض مداوم کلاس نشوند.
  const lastScrollY = useRef(0);
  const ticking = useRef(false);
  const SCROLL_BUFFER = 6;
  const SHOW_ABOVE = 90; // زیر این مقدار همیشه باز است

  useEffect(() => {
    lastScrollY.current = window.pageYOffset || document.documentElement.scrollTop;

    const handleScroll = () => {
      if (ticking.current) return;
      ticking.current = true;

      requestAnimationFrame(() => {
        const currentY = Math.max(0, window.pageYOffset || document.documentElement.scrollTop);
        const delta = currentY - lastScrollY.current;

        setIsScrolledDown(currentY > 10);

        if (currentY <= SHOW_ABOVE) {
          setNavHidden(false);
        } else if (delta > SCROLL_BUFFER) {
          setNavHidden(true);
        } else if (delta < -SCROLL_BUFFER) {
          setNavHidden(false);
        }

        lastScrollY.current = currentY;
        ticking.current = false;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  // بستن دراپ‌داون با کلیک بیرون از باکس جستجو
  useEffect(() => {
    const onDocClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
      if (megaRef.current && !megaRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDocClick);
    return () => document.removeEventListener('pointerdown', onDocClick);
  }, []);

  const openMega = useCallback(() => {
    clearTimeout(closeTimer.current);
    setIsOpen(true);
  }, []);

  const scheduleCloseMega = useCallback(() => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setIsOpen(false), 160);
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    setSearchOpen(false);
    setActiveIndex(-1);
  }, [location.pathname, location.search]);

  useEffect(() => {
    refreshCart();
    refreshMessages();
    // فقط یک‌بار در ورود منو؛ تغییر صفحه نیازی به درخواست تکراری ندارد
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);

  // اگر ردیف دسته‌بندی‌ها موقع اسکرول بسته شد، مگامنوی باز را هم ببند
  useEffect(() => {
    if (navHidden) setIsOpen(false);
  }, [navHidden]);

  // جستجوی زنده با تاخیر (Debounce)
  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) {
      setResults([]);
      setActiveIndex(-1);
      return;
    }
    let active = true; // جلوگیری از نمایش نتیجه‌ی قدیمی روی تایپ جدید
    const timer = setTimeout(() => {
      fetchProducts({ search: value })
        .then((data) => {
          if (!active) return;
          setResults((data || []).slice(0, 6));
          setActiveIndex(-1);
        })
        .catch(() => active && setResults([]));
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const closeSearch = () => {
    setSearchOpen(false);
    setActiveIndex(-1);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const value = query.trim();
    if (value) setHistory(saveSearch(value));
    navigate(value ? `/AllProductList?search=${encodeURIComponent(value)}` : "/AllProductList");
    closeSearch();
  };

  const handleKeyDown = (e) => {
    if (!searchOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      if (query.trim().length >= 2) setSearchOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSearchOpen(true);
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(-1, i - 1));
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && results[activeIndex]) {
        e.preventDefault();
        setHistory(saveSearch(query.trim()));
        navigate(`/Product/${results[activeIndex].id}`);
        closeSearch();
      } else {
        handleSearch(e);
      }
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  };

  const goToProduct = (id) => {
    navigate(`/Product/${id}`);
    closeSearch();
  };

  const linkQuery = (value) => `/AllProductList?search=${encodeURIComponent(value)}`;

  const warmSection = (section, path) => {
    preloadRoute(path);
    fetchProducts({ section, limit: 100 }).catch(() => {});
    if (section === "amazing" || section === "popular") {
      fetchSectionSliderProducts(section, 100).catch(() => {});
    }
  };

  const openSelected = (value) => {
    setHistory(saveSearch(value));
    navigate(linkQuery(value));
    closeSearch();
  };

  const clearHistory = () => setHistory(clearSearchHistory());

  const hasQuery = query.trim().length >= 2;

  // محاسبهٔ ابعاد مگامنو بر اساس محتوای دستهٔ فعال تا فضای خالی اضافه نماند
  const activeMegaCategory = menuCategories.find((c) => c.key === activeCategory) || null;
  const megaIsAll = !activeMegaCategory;
  const megaGroups = activeMegaCategory ? (activeMegaCategory.subgroups || []) : [];
  const megaCols = Math.min(4, Math.max(1, Math.ceil(megaGroups.length / 5) || 1));
  const megaContentWidth = megaIsAll ? null : Math.max(280, megaCols * 172 + 44);

  return (
    <>
      <header className="Header">
        <p>فروشگاه صوتی تصویری <span className="AvayHeader">آوای</span> انعکاس</p>
      </header>

      <div className={`HeaderWrapper ${isScrolledDown ? 'scrolled' : ''} ${navHidden ? 'nav-hidden' : ''} ${isCart ? "cart-page-margin" : ""}`}>
        <div className="MenuTop">
          <Link to="/" className="logo" onMouseEnter={() => preloadRoute("/")}>آوای <span className="logo2">انعکاس</span></Link>

          <form className="search-container" onSubmit={handleSearch} role="search" ref={searchWrapRef}>
            <FontAwesomeIcon icon={faSearch} className="searchIcon" />
            <span className={`search-placeholder ${query ? "is-hidden" : ""}`} aria-hidden="true">
              جستجو در <b className="brandSearch">آوای انعکاس</b>
            </span>
            <input
              className="search"
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={handleKeyDown}
              placeholder=""
              aria-label="جستجو در سایت"
              autoComplete="off"
            />

            {searchOpen && (
              <div className="search-pop">
                {hasQuery ? (
                  <>
                    {results.length > 0 ? (
                      <>
                        <div className="search-pop-head">پیشنهادها</div>
                        <ul className="search-pop-list">
                          {results.map((p, i) => (
                            <li key={p.id}>
                              <div
                                className={`search-pop-item ${i === activeIndex ? 'active' : ''}`}
                                onClick={() => goToProduct(p.id)}
                                onMouseEnter={() => setActiveIndex(i)}
                                role="button"
                                tabIndex={-1}
                              >
                                <SafeImg className="search-pop-thumb" src={p.image} alt={p.title} width="48" height="48" />
                                <div className="search-pop-info">
                                  <span className="search-pop-title">{p.title}</span>
                                  <span className="search-pop-price">{formatPrice(p.price)} <span>تومان</span></span>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                        <div className="search-pop-footer">
                          <button type="button" className="search-pop-viewall" onClick={handleSearch}>
                            <span>مشاهده همه نتایج</span>
                            <span className="search-pop-chevron">‹</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="search-pop-empty">محصولی با این عبارت پیدا نشد</div>
                    )}
                  </>
                ) : (
                  <div className="search-pop-hot">
                    {history.length > 0 && (
                      <>
                        <div className="search-pop-head search-pop-head-row">
                          <span><FontAwesomeIcon icon={faClockRotateLeft} className="search-pop-head-icon" /> تاریخچه جستجو</span>
                          <button type="button" className="search-pop-clear" onClick={clearHistory} aria-label="پاک کردن تاریخچه">
                            <FontAwesomeIcon icon={faTrash} /> پاک کردن
                          </button>
                        </div>
                        <div className="search-pop-chips">
                          {history.map((t) => (
                            <span key={t} className="search-pop-chip" onClick={() => openSelected(t)} role="button" tabIndex={-1}>
                              {t}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                    <div className="search-pop-head"><span className="search-pop-head-fire">🔥</span> جستجوهای پرطرفدار</div>
                    <div className="search-pop-chips">
                      {(popular.length ? popular : HOT_KEYWORDS).map((k) => (
                        <span key={k} className="search-pop-chip search-pop-chip-hot" onClick={() => openSelected(k)} role="button" tabIndex={-1}>
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>

          <div className="LeftHed">
            {isAdmin && (
              <Link to="/AdminPannel" className="AdminPannel" onMouseEnter={() => preloadRoute("/AdminPannel")}><h6 className="AdminPannel">
                <FontAwesomeIcon icon={faUserTie} />پنل ادمین   </h6>
              </Link>
            )}
            {loggedIn ? (
              <Link to="/Profile" className="UserContainer" onMouseEnter={() => preloadRoute("/Profile")} onFocus={() => preloadRoute("/Profile")}>
                <FontAwesomeIcon icon={faUser} />
                <span>حساب کاربری</span>
              </Link>
            ) : (
              <Link to="/LogIn/SinUp" className="UserContainer" onMouseEnter={() => preloadRoute("/login")} onFocus={() => preloadRoute("/login")}>
                <FontAwesomeIcon icon={faUser} />
                <span>ثبت نام | ورود</span>
              </Link>
            )}

            <div className="BorderLine"></div>

            <button className="massege-btn" onMouseEnter={() => preloadRoute("/Profile")} onClick={() => navigate("/Profile?tab=messages")} aria-label=" پیام ها">
              <FontAwesomeIcon icon={faBell} />
              {unreadCount > 0 && <span className="bell-unread-badge">{toPersianDigits(unreadCount)}</span>}
            </button>

            <button className="cart-btn" onMouseEnter={() => preloadRoute("/Cart")} onClick={() => navigate("/Cart")} aria-label="سبد خرید">
              <FontAwesomeIcon icon={faCartShopping} />
              {cartCount > 0 && <span className="cart-count-badge">{toPersianDigits(cartCount)}</span>}
            </button>


          </div>

          {/* آیکن پیامها در موبایل (در نوار پایین نیست، داخل سربرگ نمایش داده میشود) */}
        <button type="button" className="mobile-bell-btn" onClick={() => navigate("/Profile?tab=messages")} aria-label="پیام ها">
            <FontAwesomeIcon icon={faBell} />
            {unreadCount > 0 && <span className="bell-unread-badge">{toPersianDigits(unreadCount)}</span>}
          </button>
        </div>
  
        <div className="Border"></div>

        <nav className="Menu" aria-label="منوی اصلی">
          <ul>
            <li
              ref={megaRef}
              className="category-trigger"
              onMouseEnter={openMega}
              onMouseLeave={scheduleCloseMega}
              onPointerEnter={(e) => e.pointerType === "mouse" && openMega()}
              onFocus={openMega}
            >
              <button
                type="button"
                className="trigger-btn"
                onClick={() => { clearTimeout(closeTimer.current); setIsOpen((v) => !v); }}
                aria-expanded={isOpen}
                aria-haspopup="true"
              >
                <span className="hamburger"><FontAwesomeIcon icon={faBars} /></span>
                <span>دسته‌بندی کالاها</span>
              </button>

              {isOpen && (
                <div
                  className={`digikala-mega-menu ${megaIsAll ? "mega-menu--all" : "mega-menu--category"}`}
                  style={megaContentWidth ? { "--mega-content-width": `${megaContentWidth}px` } : undefined}
                >
                  <div className="sidebar">
                    {menuCategories.map((cat) => (
                      <div
                        key={cat.key}
                        className={`sidebar-item ${activeCategory === cat.key ? "active" : ""}`}
                        onMouseEnter={() => setActiveCategory(cat.key)}
                        onClick={() => setActiveCategory(cat.key)}
                      >
                        <span>{cat.title}</span>
                        <span className="sidebar-chevron">‹</span>
                      </div>
                    ))}
                    <div
                      className={`sidebar-item sidebar-item--all ${activeCategory === "__all__" ? "active" : ""}`}
                      onMouseEnter={() => setActiveCategory("__all__")}
                      onClick={() => setActiveCategory("__all__")}
                    >
                      <span>همه دسته‌بندی‌ها</span>
                      <span className="sidebar-chevron">‹</span>
                    </div>
                  </div>
                  <div className="content-area">
                    {megaIsAll ? (
                      <div className="mega-all">
                        <div className="mega-all-head">
                          <h4>همه دسته‌بندی‌ها</h4>
                          <Link to="/Catagoryes" onClick={() => setIsOpen(false)}>مشاهده صفحه دسته‌بندی‌ها</Link>
                        </div>
                        <div className="mega-all-grid">
                          {menuCategories.map((cat) => (
                            <div key={cat.key} className="mega-all-col">
                              <Link
                                className="mega-all-title"
                                to={`/AllProductList?category=${encodeURIComponent(cat.title)}`}
                                onClick={() => setIsOpen(false)}
                              >
                                {cat.title}
                                <span className="chevron">‹</span>
                              </Link>
                              <ul className="item-list">
                                {(cat.subgroups || []).slice(0, 3).map((item, itemIndex) => (
                                  <li key={itemIndex} className="item-link">
                                    <Link
                                      onClick={() => { setIsOpen(false); setHistory(saveSearch(item)); }}
                                      to={linkQuery(item)}
                                    >
                                      {item}
                                    </Link>
                                  </li>
                                ))}
                                {cat.subgroups && cat.subgroups.length > 3 && (
                                  <li className="item-link item-link--more">
                                    <Link
                                      to={`/AllProductList?category=${encodeURIComponent(cat.title)}`}
                                      onClick={() => setIsOpen(false)}
                                    >
                                      همه محصولات
                                    </Link>
                                  </li>
                                )}
                                {(!cat.subgroups || cat.subgroups.length === 0) && (
                                  <li className="item-link">
                                    <Link to={`/AllProductList?category=${encodeURIComponent(cat.title)}`} onClick={() => setIsOpen(false)}>
                                      مشاهده محصولات
                                    </Link>
                                  </li>
                                )}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="menu-column menu-column--active">
                        <h4 className="column-title-MegaMenu">
                          <Link
                            className="title-text"
                            to={`/AllProductList?category=${encodeURIComponent(activeMegaCategory.title)}`}
                            onClick={() => setIsOpen(false)}
                          >
                            {activeMegaCategory.title}
                          </Link>
                          <span className="chevron">›</span>
                        </h4>
                        {megaGroups.length > 0 ? (
                          <ul
                            className="item-list item-list--grid"
                            style={{ gridTemplateColumns: `repeat(${megaCols}, minmax(0, 1fr))` }}
                          >
                            {megaGroups.map((item, itemIndex) => (
                              <li key={itemIndex} className="item-link">
                                <Link
                                  onClick={() => { setIsOpen(false); setHistory(saveSearch(item)); }}
                                  to={linkQuery(item)}
                                >
                                  {item}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <ul className="item-list">
                            <li className="item-link">
                              <Link
                                to={`/AllProductList?category=${encodeURIComponent(activeMegaCategory.title)}`}
                                onClick={() => setIsOpen(false)}
                              >
                                مشاهده همه محصولات این دسته
                              </Link>
                            </li>
                          </ul>
                        )}
                        <div className="mega-cat-footer">
                          <Link
                            className="mega-cat-all-btn"
                            to={`/AllProductList?category=${encodeURIComponent(activeMegaCategory.title)}`}
                            onClick={() => setIsOpen(false)}
                          >
                            <span>مشاهده همه محصولات «{activeMegaCategory.title}»</span>
                            <span className="mega-cat-arrow">←</span>
                          </Link>
                          <button
                            type="button"
                            className="mega-cat-back"
                            onMouseEnter={() => setActiveCategory("__all__")}
                            onClick={() => setActiveCategory("__all__")}
                          >
                            همه دسته‌بندی‌ها
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </li>

            <li><Link to="/Sections/Amazing" onMouseEnter={() => warmSection("amazing", "/Sections/Amazing")}><FontAwesomeIcon icon={faBurst} /> شگفت‌انگیزها</Link></li>
            <li><Link to="/Sections/Trending" onMouseEnter={() => warmSection("trending", "/Sections/Trending")}><FontAwesomeIcon icon={faSun} /> ترندترین‌ها</Link></li>
            <li><Link to="/Sections/BestSeller" onMouseEnter={() => warmSection("best_seller", "/Sections/BestSeller")}><FontAwesomeIcon icon={faFire} /> پرفروش‌ترین‌ها</Link></li>
            <li><Link to="/Sections/Popular" onMouseEnter={() => warmSection("popular", "/Sections/Popular")}><FontAwesomeIcon icon={faHeart} /> محبوب‌ترین‌ها</Link></li>
          </ul>
        </nav>
      </div>

      <nav className="MobileMenu" aria-label="منوی موبایل">
        <div className="IconMenuContainer">
          <NavLink className={({ isActive }) => (isActive ? "active-link" : "")} to="/" onMouseEnter={() => preloadRoute("/")}>
            <FontAwesomeIcon icon={faHome} />
            <span>خانه</span>
          </NavLink>
          <NavLink className={({ isActive }) => (isActive ? "active-link" : "")} to="/Catagoryes" onMouseEnter={() => preloadRoute("/Catagoryes")}>
            <FontAwesomeIcon icon={faBars} />
            <span>دسته‌بندی</span>
          </NavLink>
          <NavLink className={({ isActive }) => (isActive ? "active-link" : "")} to="/Cart" onMouseEnter={() => preloadRoute("/Cart")}>
            <FontAwesomeIcon icon={faCartShopping} />
            <span>سبد خرید</span>
            {cartCount > 0 && <span className="mob-badge">{toPersianDigits(cartCount)}</span>}
          </NavLink>

          {loggedIn ? (
            <NavLink className={({ isActive }) => (isActive ? "active-link" : "mobUser")} to="/Profile" onMouseEnter={() => preloadRoute("/Profile")}>
              <FontAwesomeIcon icon={faUser} />
              <span>آوای من</span>
            </NavLink>
          ) : (
            <NavLink className={({ isActive }) => (isActive ? "active-link" : "mobUser")} to="/LogIn/SinUp" onMouseEnter={() => preloadRoute("/login")}>
              <FontAwesomeIcon icon={faUser} />
              <span>آوای من</span>
            </NavLink>
          )}
        </div>
      </nav>
    </>
  );
}

export default Menu;