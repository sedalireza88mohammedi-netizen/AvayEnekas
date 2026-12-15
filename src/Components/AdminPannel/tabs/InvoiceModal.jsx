import { Printer, X } from "lucide-react";
import { toman, num } from "../utils";
import InvoiceStamp from "../../Invoice/InvoiceStamp";

export default function InvoiceModal({ order, settings, onClose }) {
  if (!order) return null;

  const items = order.order_items || [];
  const storeTitle = settings?.title || "فروشگاه آوای انعکاس";
  const storeAddress = settings?.address || "";
  const storePhone = settings?.phone_support || "";
  const storeEmail = settings?.email_support || "";

  const rawTotal = Number(order.raw_total) || items.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0);
  const discount = Number(order.discount_amount) || 0;
  const shipping = Number(order.shipping_cost) || 0;
  const total = order.total != null ? Number(order.total) || 0 : Math.max(0, rawTotal + shipping - discount);
  const paymentText =
    typeof order.payment === "string"
      ? order.payment
      : order.payment?.status || order.payment?.title || "—";

  const handlePrint = () => {
    document.body.classList.add("printing-invoice");
    const cleanup = () => {
      document.body.classList.remove("printing-invoice");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--invoice" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header no-print">
          <h3>فاکتور سفارش {order.id}</h3>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="بستن پنجره">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className="invoice-print">
            <div className="invoice-head">
              <div>
                <h2>{storeTitle}</h2>
                {storeAddress && <p className="muted small">{storeAddress}</p>}
                {storePhone && <p className="muted small mono" dir="ltr">{storePhone}</p>}
                {storeEmail && <p className="muted small mono" dir="ltr">{storeEmail}</p>}
              </div>
              <div className="invoice-meta">
                <p className="bold">فاکتور رسمی فروش</p>
                <p className="mono small">شماره: {order.id}</p>
                <p className="mono small">تاریخ: {order.date || "—"}</p>
                <p className="small">وضعیت سفارش: {order.status || "—"}</p>
                <p className="small">وضعیت پرداخت: {paymentText}</p>
              </div>
            </div>

            <div className="invoice-grid">
              <div>
                <p className="muted small">مشتری</p>
                <p className="bold">{order.customer || "—"}</p>
              </div>
              <div>
                <p className="muted small">تلفن</p>
                <p className="mono small" dir="ltr">{order.phone || "—"}</p>
              </div>
              <div>
                <p className="muted small">ایمیل</p>
                <p className="mono small" dir="ltr">{order.email || "—"}</p>
              </div>
              <div>
                <p className="muted small">روش ارسال</p>
                <p className="small">{order.shipping_method || "—"}</p>
              </div>
              {order.tracking_code && (
                <div>
                  <p className="muted small">کد رهگیری مرسوله</p>
                  <p className="mono small" dir="ltr">{order.tracking_code}</p>
                </div>
              )}
              <div style={{ gridColumn: "1 / -1" }}>
                <p className="muted small">آدرس تحویل</p>
                <p className="small">{order.address || "—"}</p>
              </div>
              {order.customer_notes && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <p className="muted small">توضیحات خریدار</p>
                  <p className="small">{order.customer_notes}</p>
                </div>
              )}
            </div>

            <table className="invoice-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>کالا</th>
                  <th>قیمت واحد</th>
                  <th>تعداد</th>
                  <th>جمع</th>
                </tr>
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
                    <td className="mono">{toman(item.subtotal ?? (Number(item.price) || 0) * (Number(item.quantity) || 0))}</td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">قلمی ثبت نشده است</td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="invoice-totals">
              <div className="invoice-total-row">
                <span className="muted">جمع کالاها</span>
                <span className="mono">{toman(rawTotal)}</span>
              </div>
              <div className="invoice-total-row">
                <span className="muted">هزینه ارسال</span>
                <span className="mono">{toman(shipping)}</span>
              </div>
              {discount > 0 && (
                <div className="invoice-total-row">
                  <span className="muted">تخفیف {order.coupon_code ? `(${order.coupon_code})` : ""}</span>
                  <span className="mono">- {toman(discount)}</span>
                </div>
              )}
              <div className="invoice-total-row is-final">
                <span>مبلغ قابل پرداخت</span>
                <span className="mono">{toman(total)}</span>
              </div>
            </div>

            <InvoiceStamp order={order} compact />

            <div className="invoice-foot">
              <span>روش/وضعیت پرداخت: {paymentText}</span>
              {order.coupon_code && <span className="mono">کوپن: {order.coupon_code}</span>}
              {order.tracking_code && <span className="mono">کد رهگیری: {order.tracking_code}</span>}
            </div>
          </div>

          <div className="modal-actions no-print">
            <button type="button" className="btn btn-primary" onClick={handlePrint}>
              <Printer size={16} /> چاپ / ذخیره PDF
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              بستن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
