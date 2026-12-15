import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getOrderByCode } from "../../api";
import { getPhone } from "../../auth";
import {
  formatInvoiceSignature,
  invoiceSignature,
  signaturesMatch,
} from "../../invoiceSecurity";
import "./invoice.css";

const toPersianDigits = (num) =>
  (num || 0).toString().replace(/\d/g, (x) => "۰۱۲۳۴۵۶۷۸۹"[x]);

const formatPrice = (value) =>
  (Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

function formatDate(value) {
  if (!value) return "—";
  const raw = String(value).trim();
  if (/^[0-9]{4}\/[0-9]{1,2}\/[0-9]{1,2}$/.test(raw)) return toPersianDigits(raw);
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return toPersianDigits(raw);
    return toPersianDigits(
      d.toLocaleDateString("fa-IR", { day: "numeric", month: "long", year: "numeric" })
    );
  } catch {
    return toPersianDigits(raw);
  }
}

export default function VerifyInvoice() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const expected = (params.get("sig") || "").toUpperCase();

  const [phone, setPhone] = useState(getPhone() || "");
  const [codeInput, setCodeInput] = useState(code || "");
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null);
  const [actual, setActual] = useState("");
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  const lookup = useCallback(
    async (phoneValue) => {
      const clean = String(phoneValue || "").trim();
      const cleanCode = String(codeInput || "").trim();
      if (!cleanCode) {
        setError("کد فاکتور را وارد کنید.");
        return;
      }
      if (!clean) {
        setError("شمارهٔ موبایل خریدار را وارد کنید.");
        return;
      }
      setBusy(true);
      setError("");
      setOrder(null);
      setActual("");
      setSearched(true);
      try {
        const data = await getOrderByCode(cleanCode, clean);
        if (!data || !data.id) throw new Error("not-found");
        setOrder(data);
        const sig = await invoiceSignature(data);
        setActual(sig);
      } catch {
        setError(
          "سفارشی با این کد و شماره پیدا نشد. شماره را دقیقاً مثل زمان خرید وارد کنید."
        );
      } finally {
        setBusy(false);
      }
    },
    [codeInput]
  );

  useEffect(() => {
    if (phone && codeInput) lookup(phone);
    // فقط یک‌بار در ورود صفحه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matched = order && expected ? signaturesMatch(actual, expected) : false;
  const items = Array.isArray(order?.order_items) ? order.order_items : [];

  return (
    <div className="verify-invoice">
      <h2>استعلام اصالت فاکتور</h2>
      <p className="verify-sub">
        {code ? (
          <>
            کد فاکتور: <b dir="ltr">{toPersianDigits(code)}</b>
            <br />
          </>
        ) : null}
        برای دیدن اطلاعات رسمی سفارش و بررسی دست‌کاری‌نشدن فاکتور، کد فاکتور و شمارهٔ
        موبایلی که سفارش با آن ثبت شده را وارد کنید.
      </p>

      <label htmlFor="verify-code">کد فاکتور</label>
      <input
        id="verify-code"
        type="text"
        inputMode="numeric"
        placeholder="مثلاً 1024"
        value={codeInput}
        onChange={(e) => setCodeInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") lookup(phone);
        }}
      />

      <label htmlFor="verify-phone">شمارهٔ موبایل خریدار</label>
      <input
        id="verify-phone"
        type="tel"
        inputMode="tel"
        placeholder="09xxxxxxxxx"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") lookup(phone);
        }}
      />
      <button type="button" onClick={() => lookup(phone)} disabled={busy}>
        {busy ? "در حال استعلام…" : "استعلام فاکتور"}
      </button>

      {error ? (
        <div className="verify-result is-invalid">
          <strong>فاکتور پیدا نشد</strong>
          <p>{error}</p>
        </div>
      ) : null}

      {order ? (
        <>
          {expected ? (
            matched ? (
              <div className="verify-result is-valid">
                <strong>✓ فاکتور معتبر است</strong>
                <p>
                  کد اصالت فاکتور با اطلاعات رسمی این سفارش در سایت مطابقت دارد؛ نسخهٔ
                  چاپ‌شده با اطلاعات زیر باید یکسان باشد.
                </p>
              </div>
            ) : (
              <div className="verify-result is-invalid">
                <strong>✕ کد اصالت مطابقت ندارد</strong>
                <p>
                  اطلاعات این سفارش با کد اصالت داخل فاکتور نمی‌خواند؛ ممکن است فاکتور
                  تغییر کرده باشد. اطلاعات رسمی را از همین صفحه مقایسه کنید.
                </p>
              </div>
            )
          ) : (
            <div className="verify-result is-info">
              <strong>اطلاعات رسمی سفارش</strong>
              <p>در لینک فاکتور کد اصالت وجود ندارد؛ فقط اطلاعات مرجع نمایش داده می‌شود.</p>
            </div>
          )}

          <div className="verify-facts">
            <span>تاریخ ثبت</span>
            <b>{formatDate(order.date)}</b>
            <span>وضعیت سفارش</span>
            <b>{order.status || "—"}</b>
            <span>تعداد اقلام</span>
            <b>{toPersianDigits(items.length)}</b>
            <span>مبلغ قابل پرداخت</span>
            <b>{toPersianDigits(formatPrice(order.total))} تومان</b>
            <span>کد اصالت محاسبه‌شده</span>
            <b dir="ltr">{formatInvoiceSignature(actual)}</b>
            {expected ? (
              <>
                <span>کد اصالت فاکتور</span>
                <b dir="ltr">{formatInvoiceSignature(expected)}</b>
              </>
            ) : null}
          </div>
        </>
      ) : null}

      {!order && !error && !searched ? (
        <p className="verify-sub" style={{ marginTop: 14 }}>
          اطلاعات فاکتور فقط به خریدار (با شمارهٔ ثبت‌شده) نمایش داده می‌شود.
        </p>
      ) : null}

      <p className="verify-sub" style={{ marginTop: 18 }}>
        <Link to="/">بازگشت به فروشگاه</Link>
      </p>
    </div>
  );
}