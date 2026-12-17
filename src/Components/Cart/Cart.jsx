import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Minus, Plus, Trash2, ShoppingCart, ShoppingBag, Loader2, X, LogIn, UserCheck,
  Ticket, Truck, BadgePercent,
} from 'lucide-react';
import "./Cart.css";
import {
  getCart, updateCartItem, removeCartItem, checkoutCart, getProfile, getAddresses,
  fetchProduct, applyCartCoupon, removeCartCoupon, getSiteSettings,
} from '../../api';
import InvoiceDocument from '../Invoice/InvoiceDocument';
import useInvoiceSignature from '../Invoice/useInvoiceSignature';
import { downloadInvoicePdf, printInvoiceDocument } from '../Invoice/invoicePdf';
import { useCartStore } from '../../cartStore';
import { usePageMeta } from '../../useSeo';
import SafeImg from '../../SafeImg';
import { isLoggedIn } from '../../auth';
import { toEnglishDigits } from '../../utils/digits';

const toPersianDigits = (num) =>
  (num || 0).toString().replace(/\d/g, (x) => '۰۱۲۳۴۵۶۷۸۹'[x]);

const formatPrice = (price) =>
  (Number(price) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const toman = (value) => `${toPersianDigits(formatPrice(value))} تومان`;

export default function Cart() {
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [form, setForm] = useState({ customer: '', phone: '', address: '', email: '', location: '' });
  const [order, setOrder] = useState(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceStore, setInvoiceStore] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const invoiceRef = useRef(null);
  const invoiceSig = useInvoiceSignature(order);

  useEffect(() => {
    if (!invoiceOpen) return;
    let alive = true;
    getSiteSettings().then((data) => { if (alive) setInvoiceStore(data); });
    return () => { alive = false; };
  }, [invoiceOpen]);

  const handleInvoicePdf = async () => {
    setPdfBusy(true);
    setPdfError('');
    try {
      await downloadInvoicePdf(invoiceRef.current, `invoice-${order?.id || "order"}.pdf`);
    } catch {
      setPdfError("دانلود مستقیم PDF در این مرورگر ممکن نشد؛ پنجرهٔ چاپ باز شد.");
      printInvoiceDocument();
    } finally {
      setPdfBusy(false);
    }
  };
  const [error, setError] = useState('');
  const [authNote, setAuthNote] = useState('');
  const [profile, setProfile] = useState({});
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');

  // کد تخفیف
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponMessage, setCouponMessage] = useState('');

  // قیمت اصلی محصولات (برای نمایش تخفیف هر کالا در سبد)
  const [productInfo, setProductInfo] = useState({});
  const productInfoRef = useRef({});

  const logged = isLoggedIn();
  const { refreshCart } = useCartStore();

  usePageMeta({ title: 'سبد خرید | آوای انعکاس' });

  // بک‌اند سبد خرید قیمت قبلی را برنمی‌گرداند؛ برای نمایش «تخفیف»
  // اطلاعات هر محصول را یک بار می‌گیریم و کش می‌کنیم.
  const enrichProducts = useCallback((data) => {
    const ids = [
      ...new Set(((data && data.items) || []).map((item) => Number(item.product_id)).filter(Boolean)),
    ];
    const missing = ids.filter((id) => !productInfoRef.current[id]);
    if (!missing.length) return;
    Promise.all(missing.map((id) => fetchProduct(id).catch(() => null))).then((rows) => {
      const next = { ...productInfoRef.current };
      rows.forEach((p) => {
        if (p) next[Number(p.id)] = p;
      });
      productInfoRef.current = next;
      setProductInfo(next);
    });
  }, []);

  useEffect(() => {
    let active = true;
    getCart()
      .then((data) => {
        if (!active) return;
        setCart(data);
        enrichProducts(data);
      })
      .catch(() => active && setCart({ total_items: 0, total_price: 0, items: [] }))
      .finally(() => active && setLoading(false));
    refreshCart();
    if (logged) {
      Promise.all([
        getProfile().catch(() => ({})),
        getAddresses().catch(() => []),
      ]).then(([p, a]) => {
        if (!active) return;
        const prof = p || {};
        const list = a || [];
        setProfile(prof);
        setAddresses(list);
        const def = list.find((x) => x.is_default) || list[0];
        if (def) setSelectedAddressId(def.id);
        setForm((prev) => ({
          ...prev,
          customer: prof.NameAndFamily || prev.customer,
          phone: prof.Number || prev.phone,
          email: prof.Email || prev.email,
          address: def ? def.address : prev.address,
        }));
      });
    }
    return () => { active = false; };
  }, [refreshCart, logged, enrichProducts]);

  const refresh = async () => {
    try {
      const data = await getCart();
      setCart(data);
      enrichProducts(data);
    } catch {
      setCart({ total_items: 0, total_price: 0, items: [] });
    }
    refreshCart();
  };

  const changeQty = async (item, quantity) => {
    if (quantity <= 0) return removeItem(item);
    if (quantity > (item.stock || 0)) quantity = item.stock || 1;
    setBusy(true);
    try {
      const data = await updateCartItem(item.product_id, quantity);
      if (data) {
        setCart(data);
        enrichProducts(data);
      } else await refresh();
    } catch {
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (item) => {
    setBusy(true);
    try {
      const data = await removeCartItem(item.product_id);
      if (data) {
        setCart(data);
        enrichProducts(data);
      } else await refresh();
    } catch {
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const openCheckout = () => {
    setAuthNote('');
    setError('');
    if (!logged) {
      setAuthNote('برای ثبت سفارش ابتدا وارد حساب کاربری شوید.');
      return;
    }
    const p = profile || {};
    if (!p.NameAndFamily || !p.Number) {
      setAuthNote('برای ثبت سفارش ابتدا اطلاعات حساب کاربری خود را در بخش پروفایل تکمیل کنید.');
      return;
    }
    setForm({
      customer: p.NameAndFamily || '',
      phone: p.Number || '',
      email: p.Email || '',
      address: '',
      location: '',
    });
    setSelectedAddressId('');
    setCheckoutOpen(true);
  };

  const submitCheckout = async (e) => {
    e.preventDefault();
    if (!form.customer.trim() || !form.phone.trim()) {
      setError('نام و شماره تماس الزامی است.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const result = await checkoutCart({
        customer: form.customer.trim(),
        phone: toEnglishDigits(form.phone.trim()),
        address: form.address.trim(),
        email: form.email.trim(),
        location: form.location.trim(),
        coupon_code: (cart && cart.coupon && cart.coupon.code) || '',
      });
      setOrder(result);
      setCheckoutOpen(false);
      setForm({ customer: '', phone: '', address: '', email: '', location: '' });
      setCouponInput('');
      setCouponMessage('');
      setCouponError('');
      await refresh();
    } catch (err) {
      setError(
        (err && err.message) || 'ثبت سفارش ناموفق بود؛ دوباره تلاش کنید.'
      );
    } finally {
      setBusy(false);
    }
  };

  const applyCoupon = async (event) => {
    if (event) event.preventDefault();
    const code = toEnglishDigits(couponInput.trim()).toUpperCase();
    if (!code) {
      setCouponError('کد تخفیف را وارد کنید.');
      setCouponMessage('');
      return;
    }
    setCouponBusy(true);
    setCouponError('');
    setCouponMessage('');
    try {
      const data = await applyCartCoupon(code);
      if (data && data.items) {
        setCart(data);
        enrichProducts(data);
      } else {
        await refresh();
      }
      setCouponInput('');
      setCouponMessage(`کد تخفیف «${code}» اعمال شد.`);
    } catch (err) {
      setCouponError((err && err.message) || 'کد تخفیف اعمال نشد؛ دوباره تلاش کنید.');
    } finally {
      setCouponBusy(false);
    }
  };

  const clearCoupon = async () => {
    setCouponBusy(true);
    setCouponError('');
    setCouponMessage('');
    try {
      const data = await removeCartCoupon();
      if (data && data.items) {
        setCart(data);
        enrichProducts(data);
      } else {
        await refresh();
      }
      setCouponMessage('کد تخفیف از سبد خرید حذف شد.');
    } catch {
      setCouponError('حذف کد تخفیف انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setCouponBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="cart-page">
        <div className="cart-loader-back"><span className="cart-loader" />در حال بارگذاری سبد...</div>
      </div>
    );
  }

  const items = (cart && cart.items) || [];

  // قیمت واحد، قیمت قبل از تخفیف و سود هر ردیف
  const pricedItems = items.map((item) => {
    const info = productInfo[Number(item.product_id)];
    const unit = Number(item.price) || 0;
    const oldUnit = Number(info && info.oldPrice) || 0;
    const quantity = Number(item.quantity) || 0;
    const hasDiscount = oldUnit > unit;
    return {
      ...item,
      unitPrice: unit,
      oldUnitPrice: hasDiscount ? oldUnit : 0,
      lineSaving: hasDiscount ? (oldUnit - unit) * quantity : 0,
    };
  });

  const totalItems = Number(cart && cart.total_items) || 0;
  const subtotal = Number(cart && (cart.subtotal ?? cart.total_price)) || 0;
  const coupon = (cart && cart.coupon) || null;
  const couponDiscount =
    Number((coupon && coupon.discount_amount) ?? (cart && cart.discount_amount)) || 0;
  const shippingCost = Number(cart && cart.shipping_cost) || 0;
  const freeShippingThreshold = Number(cart && cart.free_shipping_threshold) || 0;
  const finalPrice =
    cart && cart.final_price != null
      ? Number(cart.final_price) || 0
      : Math.max(0, subtotal - couponDiscount + shippingCost);
  const productSavings = pricedItems.reduce((sum, item) => sum + item.lineSaving, 0);
  const totalSaved = productSavings + couponDiscount;
  const remainingForFreeShipping =
    shippingCost > 0 && freeShippingThreshold > subtotal ? freeShippingThreshold - subtotal : 0;

  return (
    <div className="cart-page">
      <div className="cart-head">
        <h1>سبد خرید</h1>
        {totalItems > 0 && <span className="cart-head-count">{toPersianDigits(totalItems)} کالا</span>}
      </div>

      {order && (
        <div className="cart-order-success">
          <ShoppingBag size={40} />
          <h2>سفارش شما ثبت شد</h2>
          <p>
            کد پیگیری: <strong>{order.id}</strong>
          </p>
          <p className="cart-order-status">وضعیت: {order.status}</p>

          <div className="cart-receipt">
            <div>
              <span>تعداد کالا</span>
              <span>{toPersianDigits(order.items ?? 0)}</span>
            </div>
            {Number(order.raw_total) > 0 && (
              <div>
                <span>جمع کالاها</span>
                <span>{toman(order.raw_total)}</span>
              </div>
            )}
            {Number(order.discount_amount) > 0 && (
              <div className="cart-receipt-discount">
                <span>تخفیف{order.coupon_code ? ` (${order.coupon_code})` : ""}</span>
                <span>− {toman(order.discount_amount)}</span>
              </div>
            )}
            <div>
              <span>هزینه ارسال</span>
              <span>{Number(order.shipping_cost) > 0 ? toman(order.shipping_cost) : "رایگان"}</span>
            </div>
            <div className="cart-receipt-final">
              <span>مبلغ پرداختی</span>
              <span>{toman(order.total)}</span>
            </div>
          </div>

          <div className="cart-order-actions">
            <button type="button" className="cart-btn-primary" onClick={() => setInvoiceOpen((v) => !v)}>
              {invoiceOpen ? "بستن فاکتور" : "مشاهده و دانلود فاکتور"}
            </button>
            {isLoggedIn() && (
              <Link to={`/Profile?invoice=${encodeURIComponent(order.id)}&tab=orders`} className="cart-btn-ghost">
                فاکتور در پنل کاربری
              </Link>
            )}
            <Link to="/" className="cart-btn-ghost">بازگشت به فروشگاه</Link>
            <button className="cart-btn-ghost" onClick={() => { setOrder(null); setInvoiceOpen(false); }}>بستن</button>
          </div>

          {invoiceOpen && (
            <div className="cart-invoice-preview">
              <div className="cart-invoice-toolbar">
                <button type="button" className="cart-btn-primary" onClick={handleInvoicePdf} disabled={pdfBusy}>
                  {pdfBusy ? "در حال ساخت PDF..." : "دانلود PDF"}
                </button>
                <button type="button" className="cart-btn-ghost" onClick={() => printInvoiceDocument()}>چاپ فاکتور</button>
              </div>
              {pdfError ? <p className="cart-invoice-error">{pdfError}</p> : null}
              <div ref={invoiceRef} className="cart-invoice-doc">
                <InvoiceDocument order={order} settings={invoiceStore} signature={invoiceSig} />
              </div>
            </div>
          )}
        </div>
      )}

      {!order && items.length === 0 && (
        <div className="cart-empty">
          <ShoppingCart size={56} />
          <h2>سبد خرید شما خالی است</h2>
          <p>محصولی در سبد خرید شما نیست؛ از فروشگاه خرید کنید.</p>
          <Link to="/" className="cart-btn-primary">مشاهده محصولات</Link>
        </div>
      )}

      {!order && items.length > 0 && (
        <div className="cart-layout">
          <div className="cart-items">
            {pricedItems.map((item) => (
              <div key={item.product_id} className="cart-item">
                <Link to={`/Product/${item.product_id}`} className="cart-item-img">
                  <SafeImg src={item.image} alt={item.name} width="90" height="90" />
                </Link>
                <div className="cart-item-info">
                  <Link to={`/Product/${item.product_id}`} className="cart-item-name">
                    {item.name}
                  </Link>
                  {item.sku && (
                    <span className="cart-item-sku">کد کالا: {toPersianDigits(item.sku)}</span>
                  )}
                  <span className="cart-item-unit">
                    {toman(item.unitPrice)} × {toPersianDigits(item.quantity)}
                    {item.oldUnitPrice > 0 && (
                      <s className="cart-item-old">{toman(item.oldUnitPrice)}</s>
                    )}
                  </span>
                  {item.lineSaving > 0 && (
                    <span className="cart-item-save">
                      تخفیف این کالا: {toman(item.lineSaving)}
                    </span>
                  )}
                  {item.stock != null && item.stock <= 0 && (
                    <span className="cart-item-nostock">ناموجود</span>
                  )}
                </div>
                <div className="cart-item-qty">
                  <button
                    onClick={() => changeQty(item, item.quantity - 1)}
                    disabled={busy}
                    aria-label="کاهش تعداد"
                  >
                    <Minus size={15} />
                  </button>
                  <span>{toPersianDigits(item.quantity)}</span>
                  <button
                    onClick={() => changeQty(item, item.quantity + 1)}
                    disabled={busy || (item.stock != null && item.quantity >= item.stock)}
                    aria-label="افزایش تعداد"
                  >
                    <Plus size={15} />
                  </button>
                </div>
                <span className="cart-item-subtotal">
                  {toman(item.subtotal)}
                </span>
                <button
                  className="cart-item-remove"
                  onClick={() => removeItem(item)}
                  disabled={busy}
                  aria-label="حذف از سبد"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>

          <div className="cart-summary">
            <h3>خلاصه سفارش</h3>

            <div className="cart-coupon">
              <div className="cart-coupon-title">
                <Ticket size={15} /> کد تخفیف
              </div>
              {coupon ? (
                <div className="cart-coupon-applied">
                  <span className="cart-coupon-code">
                    <BadgePercent size={14} /> {coupon.code}
                  </span>
                  <button type="button" onClick={clearCoupon} disabled={couponBusy}>
                    {couponBusy ? '...' : 'حذف'}
                  </button>
                </div>
              ) : (
                <form className="cart-coupon-form" onSubmit={applyCoupon}>
                  <input
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value);
                      setCouponError('');
                    }}
                    placeholder="کد تخفیف را وارد کنید"
                    dir="ltr"
                    autoComplete="off"
                    disabled={couponBusy}
                  />
                  <button type="submit" disabled={couponBusy || !couponInput.trim()}>
                    {couponBusy ? <Loader2 size={15} className="cart-spin" /> : 'اعمال'}
                  </button>
                </form>
              )}
              {couponError && <p className="cart-coupon-error">{couponError}</p>}
              {!couponError && couponMessage && (
                <p className="cart-coupon-ok">{couponMessage}</p>
              )}
            </div>

            <div className="cart-summary-row">
              <span>تعداد کالا</span>
              <span>{toPersianDigits(totalItems)}</span>
            </div>
            <div className="cart-summary-row">
              <span>جمع کالاها</span>
              <span>{toman(subtotal)}</span>
            </div>
            {productSavings > 0 && (
              <div className="cart-summary-row cart-summary-discount">
                <span>تخفیف محصولات</span>
                <span>{toman(productSavings)}</span>
              </div>
            )}
            {couponDiscount > 0 && (
              <div className="cart-summary-row cart-summary-discount">
                <span>کد تخفیف {coupon && coupon.code ? `(${coupon.code})` : ''}</span>
                <span>{toman(couponDiscount)}</span>
              </div>
            )}
            <div className="cart-summary-row">
              <span className="cart-summary-ship-label">
                <Truck size={14} /> هزینه ارسال
              </span>
              <span>{shippingCost > 0 ? toman(shippingCost) : 'رایگان'}</span>
            </div>
            {remainingForFreeShipping > 0 && (
              <p className="cart-free-ship-note">
                با {toman(remainingForFreeShipping)} خرید بیشتر، ارسال رایگان می‌شود.
              </p>
            )}
            {totalSaved > 0 && (
              <div className="cart-saved">
                سود شما از این خرید: {toman(totalSaved)}
              </div>
            )}
            <div className="cart-summary-row cart-summary-final">
              <span>مبلغ قابل پرداخت</span>
              <span>{toman(finalPrice)}</span>
            </div>
            <button
              className="cart-checkout-btn"
              onClick={openCheckout}
              disabled={busy}
            >
              ثبت سفارش
            </button>
            {authNote && (
              <div className="cart-auth-note">
                <p>{authNote}</p>
                {logged ? (
                  <Link to="/Profile" className="cart-auth-link">
                    <UserCheck size={15} /> تکمیل اطلاعات در پروفایل
                  </Link>
                ) : (
                  <Link to="/LogIn/SinUp" className="cart-auth-link">
                    <LogIn size={15} /> ورود به حساب کاربری
                  </Link>
                )}
              </div>
            )}
            <Link to="/" className="cart-continue">ادامه خرید</Link>
          </div>
        </div>
      )}

      {checkoutOpen && !order && (
        <div className="cart-modal-back">
          <div className="cart-modal">
            <button className="cart-modal-close" onClick={() => setCheckoutOpen(false)} aria-label="بستن">
              <X size={18} />
            </button>
            <h3>اطلاعات سفارش</h3>

            <div className="cart-modal-review">
              <div><span>تعداد کالا</span><span>{toPersianDigits(totalItems)}</span></div>
              <div><span>جمع کالاها</span><span>{toman(subtotal)}</span></div>
              {couponDiscount > 0 && (
                <div className="cart-modal-review-discount">
                  <span>کد تخفیف {coupon && coupon.code ? `(${coupon.code})` : ''}</span>
                  <span>{toman(couponDiscount)}</span>
                </div>
              )}
              <div>
                <span>هزینه ارسال</span>
                <span>{shippingCost > 0 ? toman(shippingCost) : 'رایگان'}</span>
              </div>
              <div className="cart-modal-review-final">
                <span>مبلغ قابل پرداخت</span>
                <span>{toman(finalPrice)}</span>
              </div>
            </div>

            <form onSubmit={submitCheckout} className="cart-modal-form">
              <input
                placeholder="نام و نام خانوادگی *"
                value={form.customer}
                onChange={(e) => setForm({ ...form, customer: e.target.value })}
              />
              <input
                placeholder="شماره تماس *"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              {addresses.length > 0 && (
                <select
                  className="cart-address-select"
                  value={selectedAddressId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedAddressId(id);
                    const sel = addresses.find((a) => String(a.id) === id);
                    setForm({ ...form, address: sel ? sel.address : '' });
                  }}
                >
                  <option value="">انتخاب از آدرس‌های ذخیره‌شده...</option>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.is_default ? 'پیش‌فرض — ' : ''}{a.title ? a.title + ' — ' : ''}{a.address}
                    </option>
                  ))}
                </select>
              )}
              <input
                placeholder={addresses.length > 0 ? 'یا آدرس جدید را بنویسید' : 'آدرس'}
                value={form.address}
                onChange={(e) => {
                  setForm({ ...form, address: e.target.value });
                  setSelectedAddressId('');
                }}
              />
              <input
                placeholder="لوکیشن (اختیاری) — لینک یا مختصات"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
              <input
                placeholder="ایمیل (اختیاری)"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              {error && <p className="cart-modal-error">{error}</p>}
              <button className="cart-checkout-btn" type="submit" disabled={busy}>
                {busy ? <Loader2 size={18} className="cart-spin" /> : 'نهایی کردن سفارش'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
