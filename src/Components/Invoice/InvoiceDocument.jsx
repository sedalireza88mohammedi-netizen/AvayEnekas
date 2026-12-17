import { useEffect, useMemo, useRef, useState } from "react";
import { fetchProduct } from "../../api";
import { invoiceTotals, formatInvoiceSignature, invoiceVerifyUrl } from "../../invoiceSecurity";
import { InvoiceQR } from "./InvoiceStamp";
import { loadInvoiceConfig, DEFAULT_INVOICE_CONFIG } from "./invoiceConfig";
import "./invoice.css";

const productImageCache = new Map();

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

const toPersianDigits = (value) =>
  String(value ?? "").replace(/\d/g, (x) => FA_DIGITS[Number(x)]);

const formatPrice = (value) => {
  const n = Number(value) || 0;
  return toPersianDigits(n.toLocaleString("en-US"));
};

function formatOrderDate(order) {
  if (!order) return "—";
  const raw = order.date == null ? "" : String(order.date).trim();
  if (/^[0-9]{4}\/[0-9]{1,2}\/[0-9]{1,2}$/.test(raw)) return toPersianDigits(raw);
  const source = order.created_at || raw;
  try {
    const d = new Date(source);
    if (!isNaN(d.getTime())) {
      return toPersianDigits(
        d.toLocaleDateString("fa-IR", { day: "numeric", month: "long", year: "numeric" })
      );
    }
  } catch {
    /* از مقدار خام استفاده می‌کنیم */
  }
  return raw ? toPersianDigits(raw) : "—";
}

const asText = (value, fallback = "—") => {
  const v = value == null ? "" : String(value).trim();
  return v || fallback;
};

const paymentTone = (payment) => {
  const p = String(payment || "");
  if (p.includes("پرداخت شده")) return "ok";
  if (p.includes("ناموفق") || p.includes("بازگشت")) return "bad";
  return "wait";
};

const statusTone = (status) => {
  const s = String(status || "");
  if (s.includes("تحویل")) return "ok";
  if (s.includes("لغو") || s.includes("مرجوع")) return "bad";
  return "wait";
};

function socialHandle(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const path = new URL(raw).pathname.replace(/\/+$/, "");
    return path ? `@${path.split("/").filter(Boolean).pop()}` : raw;
  } catch {
    return raw;
  }
}

const DEFAULT_SETTINGS = {
  title: "فروشگاه تجهیزات صوتی آوای انعکاس",
  description: "صدای حرفه‌ای، انتخاب حرفه‌ای",
  phone_support: "021-66700000",
  email_support: "info@avayenekas.com",
  address: "تهران، خیابان جمهوری، تقاطع حافظ، مجتمع تجاری پیروز",
  instagram_url: "https://instagram.com/avayenekas",
  telegram_url: "https://t.me/avayenekas",
  whatsapp_number: "",
};

/**
 * فاکتور کامل و حرفه‌ای — مشترک بین خریدار، پنل ادمین، صفحهٔ استعلام و PDF.
 * همهٔ جزئیات خرید از سفارش خوانده می‌شود و اطلاعات فروشگاه از تنظیمات سایت می‌آید.
 */
export default function InvoiceDocument({
  order,
  settings,
  invoiceConfig,
  signature = "",
  onReady,
  innerRef,
  className = "",
}) {
  const store = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const texts = { ...DEFAULT_INVOICE_CONFIG, ...loadInvoiceConfig(), ...(invoiceConfig || {}) };
  const [productImages, setProductImages] = useState({});
  const [logoFailed, setLogoFailed] = useState(false);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  const totals = useMemo(() => invoiceTotals(order), [order]);
  const items = totals?.items || [];

  const productIds = useMemo(() => {
    const raw = Array.isArray(order?.order_items)
      ? order.order_items
      : Array.isArray(order?.line_items)
        ? order.line_items
        : [];
    return Array.from(
      new Set(
        raw
          .map((it) => it.product)
          .filter((id) => id !== null && id !== undefined && id !== "")
          .map(String)
      )
    ).sort();
  }, [order]);

  const productKey = productIds.join(",");

  useEffect(() => {
    let alive = true;
    const ids = productKey ? productKey.split(",") : [];
    if (!ids.length) {
      readyRef.current?.();
      return () => { alive = false; };
    }

    const load = async () => {
      const entries = await Promise.all(
        ids.map(async (id) => {
          if (productImageCache.has(id)) return [id, productImageCache.get(id)];
          try {
            const product = await fetchProduct(id);
            const image = product?.image || "";
            productImageCache.set(id, image);
            return [id, image];
          } catch {
            productImageCache.set(id, "");
            return [id, ""];
          }
        })
      );
      if (alive) {
        setProductImages(Object.fromEntries(entries));
        readyRef.current?.();
      }
    };

    load();
    return () => { alive = false; };
  }, [productKey]);

  if (!order) return null;

  const storeTitle = asText(store.title, DEFAULT_SETTINGS.title);
  const tagline = asText(store.description, DEFAULT_SETTINGS.description);
  const storePhone = asText(store.phone_support);
  const storeEmail = asText(store.email_support);
  const storeAddress = asText(store.address);
  const instagram = socialHandle(store.instagram_url);
  const telegram = socialHandle(store.telegram_url);
  const website = "avayeenekas.ir";

  const verifyUrl = signature ? invoiceVerifyUrl(order, signature, order.phone) : "";
  const verifyShort = "avayeenekas.ir/VerifyInvoice/" + String(order.id ?? "");
  const payment = asText(order.payment);
  const status = asText(order.status);
  const itemCount = items.reduce((sum, it) => sum + (Number(it.q) || 0), 0);
  const vatPercent = Number(store.vat_percent) || 0;
  const includedVat =
    vatPercent > 0 ? Math.round((Number(totals.total) || 0) * vatPercent / (100 + vatPercent)) : 0;

  return (
    <article ref={innerRef} className={`invoice-document ${className}`.trim()}>
      <header className="inv-hero">
        <div className="inv-hero-inner">
          <div className="inv-brand">
            <div className="inv-logo-wrap">
              {logoFailed ? (
                <span className="inv-logo-fallback">آ</span>
              ) : (
                <img
                  className="inv-logo"
                  src="/Images/Logo.jpg"
                  alt={storeTitle}
                  onError={() => setLogoFailed(true)}
                />
              )}
            </div>
            <div className="inv-brand-text">
              <h1>{storeTitle}</h1>
              <div className="inv-brand-latin">AVAYE ENEKAS</div>
              <p>{tagline}</p>
            </div>
          </div>
          <div className="inv-hero-meta">
            <span className="inv-invoice-badge">فاکتور رسمی فروش</span>
            <div className="inv-hero-number">
              <span>شماره فاکتور</span>
              <strong dir="ltr">{asText(order.id)}</strong>
            </div>
            <div className="inv-hero-date">
              <span>تاریخ صدور</span>
              <strong>{formatOrderDate(order)}</strong>
            </div>
          </div>
        </div>
        <svg
          className="inv-wave"
          viewBox="0 0 1200 48"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0,20 C260,62 520,-8 800,26 C980,48 1100,36 1200,24 L1200,48 L0,48 Z" fill="#ffffff" />
        </svg>
      </header>

      <div className="inv-body">
        <div className="inv-top-grid">
          <section className="inv-card inv-customer">
            <div className="inv-card-head">
              <span className="inv-card-icon">👤</span>
              <h2>مشخصات خریدار</h2>
            </div>
            <dl className="inv-kv-list">
              <div>
                <dt>نام و نام خانوادگی</dt>
                <dd>{asText(order.customer)}</dd>
              </div>
              <div>
                <dt>شماره تماس</dt>
                <dd dir="ltr">{asText(order.phone)}</dd>
              </div>
              <div>
                <dt>ایمیل</dt>
                <dd dir="ltr">{asText(order.email)}</dd>
              </div>
              <div className="inv-kv-wide">
                <dt>نشانی تحویل</dt>
                <dd>{asText(order.address)}</dd>
              </div>
              {order.customer_notes ? (
                <div className="inv-kv-wide">
                  <dt>توضیحات خریدار</dt>
                  <dd>{order.customer_notes}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section className="inv-card inv-info">
            <div className="inv-card-head">
              <span className="inv-card-icon">🧾</span>
              <h2>اطلاعات فاکتور و وضعیت</h2>
            </div>
            <dl className="inv-kv-list">
              <div>
                <dt>وضعیت سفارش</dt>
                <dd>
                  <span className={`inv-chip inv-chip--${statusTone(status)}`}>{status}</span>
                </dd>
              </div>
              <div>
                <dt>وضعیت پرداخت</dt>
                <dd>
                  <span className={`inv-chip inv-chip--${paymentTone(payment)}`}>{payment}</span>
                </dd>
              </div>
              <div>
                <dt>تعداد اقلام</dt>
                <dd>{toPersianDigits(itemCount)} عدد در {toPersianDigits(items.length)} ردیف</dd>
              </div>
              <div>
                <dt>روش ارسال</dt>
                <dd>{asText(order.shipping_method)}</dd>
              </div>
              <div>
                <dt>هزینه ارسال</dt>
                <dd>{Number(order.shipping_cost) > 0 ? `${formatPrice(order.shipping_cost)} تومان` : "رایگان"}</dd>
              </div>
              <div>
                <dt>کد رهگیری مرسوله</dt>
                <dd dir="ltr">{asText(order.tracking_code)}</dd>
              </div>
              {order.coupon_code ? (
                <div>
                  <dt>کد تخفیف</dt>
                  <dd dir="ltr">{order.coupon_code}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>

        <section className="inv-section">
          <div className="inv-section-head">
            <h2>اقلام سفارش</h2>
            <span>{toPersianDigits(items.length)} ردیف کالا</span>
          </div>
          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th className="col-index">ردیف</th>
                  <th className="col-thumb">تصویر</th>
                  <th className="col-name">نام محصول</th>
                  <th className="col-qty">تعداد</th>
                  <th className="col-price">قیمت واحد (تومان)</th>
                  <th className="col-total">قیمت کل (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="inv-empty-row">قلمی برای این سفارش ثبت نشده است.</td>
                  </tr>
                ) : (
                  items.map((item, index) => {
                    const rawItem = (order.order_items || order.line_items || [])[index] || {};
                    const productId = rawItem.product != null ? String(rawItem.product) : "";
                    const image = productId ? productImages[productId] : "";
                    return (
                      <tr key={rawItem.id ?? index}>
                        <td className="col-index">{toPersianDigits(index + 1)}</td>
                        <td className="col-thumb">
                          <div className="inv-thumb">
                            {image ? (
                              <img src={image} alt={item.n} loading="eager" />
                            ) : (
                              <span className="inv-thumb-fallback">♪</span>
                            )}
                          </div>
                        </td>
                        <td className="col-name">
                          <strong className="inv-item-name">{item.n}</strong>
                          {item.v ? <span className="inv-item-variant">{item.v}</span> : null}
                          {productId ? <span className="inv-item-code">کد کالا: {toPersianDigits(productId)}</span> : null}
                        </td>
                        <td className="col-qty">{toPersianDigits(item.q)}</td>
                        <td className="col-price">{formatPrice(item.p)}</td>
                        <td className="col-total">{formatPrice(item.s)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="inv-bottom-grid">
          <section className="inv-totals">
            <div className="inv-total-row">
              <span>جمع کل محصولات</span>
              <strong>{formatPrice(totals.raw)} تومان</strong>
            </div>
            {totals.discount > 0 ? (
              <div className="inv-total-row inv-total-row--discount">
                <span>تخفیف ویژه{order.coupon_code ? ` (${order.coupon_code})` : ""}</span>
                <strong>− {formatPrice(totals.discount)} تومان</strong>
              </div>
            ) : null}
            <div className="inv-total-row">
              <span>هزینه ارسال</span>
              <strong>{totals.shipping > 0 ? `${formatPrice(totals.shipping)} تومان` : "رایگان"}</strong>
            </div>
            {vatPercent > 0 ? (
              <div className="inv-total-row inv-total-row--muted">
                <span>مالیات بر ارزش افزوده ({toPersianDigits(vatPercent)}٪) — شامل در مبلغ</span>
                <strong>{formatPrice(includedVat)} تومان</strong>
              </div>
            ) : null}
            <div className="inv-grand-total">
              <span>مبلغ قابل پرداخت</span>
              <strong>{formatPrice(totals.total)} <small>تومان</small></strong>
            </div>
          </section>

          <section className="inv-thanks">
            <div className="inv-thanks-head">
              <span className="inv-thanks-check">✓</span>
              <h2>{asText(texts.thanksTitle, DEFAULT_INVOICE_CONFIG.thanksTitle)}</h2>
            </div>
            <p>{asText(texts.thanksText, DEFAULT_INVOICE_CONFIG.thanksText)}</p>
            <div className="inv-trust">
              <span className="inv-trust-icon">✓</span>
              <div>
                <strong>{asText(texts.warrantyTitle, DEFAULT_INVOICE_CONFIG.warrantyTitle)}</strong>
                <p>{asText(texts.warrantyText, DEFAULT_INVOICE_CONFIG.warrantyText)}</p>
              </div>
            </div>
            {order.tracking_code ? (
              <p className="inv-thanks-tracking">
                کد رهگیری مرسولهٔ شما: <b dir="ltr">{order.tracking_code}</b>
              </p>
            ) : null}
          </section>
        </div>
      </div>

      <footer className="inv-footer">
        <div className="inv-footer-qr">
          <div className="inv-qr-box">
            <InvoiceQR value={verifyUrl} size={108} />
          </div>
          <div className="inv-footer-qr-text">
            <strong>استعلام اصالت فاکتور</strong>
            <p>برای مشاهده و بررسی اصالت فاکتور، QR را اسکن کنید یا کد زیر را در صفحهٔ استعلام وارد کنید.</p>
            <div className="inv-signature-code" dir="ltr">
              {signature ? formatInvoiceSignature(signature) : "…"}
            </div>
            <span className="inv-verify-url" dir="ltr">{verifyShort}</span>
          </div>
        </div>
        <div className="inv-footer-contact">
          <p>{storeAddress}</p>
          <p dir="ltr">{storePhone}{storeEmail ? ` · ${storeEmail}` : ""}</p>
          <p>
            {instagram ? <span dir="ltr">{instagram}</span> : null}
            {instagram && telegram ? " · " : ""}
            {telegram ? <span dir="ltr">{telegram}</span> : null}
            {(instagram || telegram) ? " · " : ""}
            <span dir="ltr">{website}</span>
          </p>
          <div className="inv-footer-brand">{asText(texts.footerNote, DEFAULT_INVOICE_CONFIG.footerNote)}</div>
        </div>
      </footer>
    </article>
  );
}
