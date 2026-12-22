import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, Package, Sparkles } from "lucide-react";
import { fetchProducts, fetchSectionSliderProducts } from "../../../api";
import { usePageMeta } from "../../../useSeo";
import RatingStars from "../../../RatingStars";
import SafeImg from "../../../SafeImg";
import { FavButton } from "../../../ProductActions";
import "./SectionAmazing.css";

const SECTION_KEY = "amazing";
const SECTION_TITLE = "شگفت‌انگیزها";
const SECTION_DESCRIPTION = "پیشنهادهای ویژه و تخفیف‌دار فروشگاه آوای انعکاس";
const SECTION_ICON = Sparkles;
const SECTION_ACCENT = "#c28b00";

const toPersianDigits = (num) => {
  const farsiDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return num.toString().replace(/\d/g, (digit) => farsiDigits[digit]);
};

const formatPrice = (price) =>
  price.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// آخرین محصولات این بخش تا برگشت به صفحه بدون اسکلت و تأخیر نمایش داده شود
let cachedSectionProducts = null;

export default function SectionAmazing() {
  usePageMeta({
    title: SECTION_TITLE + " | آوای انعکاس",
    description: SECTION_DESCRIPTION,
  });

  const [products, setProducts] = useState(cachedSectionProducts);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    // اعضای اسلایدر صفحهٔ اصلی + محصولات رویداد ویژه، بدون تکرار
    Promise.all([
      fetchSectionSliderProducts("amazing", 100).catch(() => []),
      fetchProducts({ section: SECTION_KEY, limit: 100 }),
    ])
      .then(([sliderItems, eventItems]) => {
        if (!active) return;
        const merged = [];
        const seen = new Set();
        for (const item of [...sliderItems, ...eventItems]) {
          const id = item && item.id;
          if (id === undefined || id === null || seen.has(id)) continue;
          seen.add(id);
          merged.push(item);
        }
        cachedSectionProducts = merged;
        setProducts(merged);
        setError("");
      })
      .catch(() => {
        if (!active) return;
        setProducts([]);
        setError("در حال حاضر امکان دریافت محصولات این بخش وجود ندارد.");
      });
    return () => {
      active = false;
    };
  }, []);

  const items = useMemo(() => products || [], [products]);
  const loading = products === null;

  return (
    <div className="SectionAmazing" style={{ "--section-accent": SECTION_ACCENT }}>
      <div className="SectionAmazing__hero">
        <nav className="SectionAmazing__crumbs" aria-label="مسیر صفحه">
          <Link to="/">صفحه اصلی</Link>
          <ChevronLeft size={14} />
          <span>{SECTION_TITLE}</span>
        </nav>

        <div className="SectionAmazing__heading">
          <span className="SectionAmazing__icon" aria-hidden="true">
            <SECTION_ICON size={26} />
          </span>
          <div className="SectionAmazing__heading-text">
            <h1>{SECTION_TITLE}</h1>
            <p>{SECTION_DESCRIPTION}</p>
          </div>
        </div>

        {!loading && !error && (
          <span className="SectionAmazing__count">{toPersianDigits(items.length)} محصول</span>
        )}
      </div>

      <main className="SectionAmazing__body">
        {loading && (
          <div className="SectionAmazing__grid" aria-busy="true">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="SectionAmazing__card SectionAmazing__card--skeleton" />
            ))}
          </div>
        )}

        {!loading && error && (
          <p className="SectionAmazing__message SectionAmazing__message--error">{error}</p>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="SectionAmazing__empty">
            <span className="SectionAmazing__empty-icon" aria-hidden="true">
              <Package size={34} />
            </span>
            <h2>هنوز محصولی در این بخش اضافه نشده است</h2>
            <p>
              محصولات این بخش را کارشناسان فروشگاه انتخاب می‌کنند. تا چند لحظه دیگر سر بزنید یا
              بقیه محصولات فروشگاه را ببینید.
            </p>
            <Link className="SectionAmazing__cta" to="/Catagoryes">
              مشاهده دسته‌بندی‌ها
              <ChevronLeft size={16} />
            </Link>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="SectionAmazing__grid">
            {items.map((product, index) => (
              <article key={product.id} className="SectionAmazing__card">
                <Link className="SectionAmazing__media" to={"/Product/" + product.id}>
                  <SafeImg
                    src={product.image}
                    alt={product.title}
                    loading={index < 6 ? "eager" : "lazy"}
                    width="320"
                    height="320"
                  />
                  {product.discount > 0 && (
                    <span className="SectionAmazing__discount">
                      {toPersianDigits(product.discount)}٪
                    </span>
                  )}
                  <FavButton id={product.id} size={18} />
                </Link>

                <div className="SectionAmazing__body">
                  <span className="SectionAmazing__category">{product.category}</span>
                  <Link className="SectionAmazing__title" to={"/Product/" + product.id}>
                    {product.title}
                  </Link>
                  <RatingStars rating={product.rating} size={14} />

                  <div className="SectionAmazing__footer">
                    <div className="SectionAmazing__price">
                      {product.discount > 0 && (
                        <span className="SectionAmazing__price-old">
                          {toPersianDigits(formatPrice(product.oldPrice))}
                        </span>
                      )}
                      <strong>{toPersianDigits(formatPrice(product.price))}</strong>
                      <span className="SectionAmazing__currency">تومان</span>
                    </div>

                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="SectionAmazing__more">
            <Link to="/" className="SectionAmazing__more-link">
              بازگشت به صفحه اصلی فروشگاه
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
