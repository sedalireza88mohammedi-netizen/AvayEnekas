import { useMemo, useEffect, useState } from "react";
import qrcode from "../../vendor/qrcode-generator";
import {
  formatInvoiceSignature,
  invoiceSignature,
  invoiceVerifyUrl,
} from "../../invoiceSecurity";
import "./invoice.css";

/** QR به‌صورت کاملاً محلی و بدون ارسال آدرس فاکتور به سرویس بیرونی ساخته می‌شود. */
function qrImageUrl(value, size) {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const cell = Math.max(2, Math.ceil((size * 2) / count));
  return qr.createDataURL(cell, 2);
}

/** تصویر QR با تولید محلی؛ هیچ درخواستی به سرور خارجی ارسال نمی‌شود. */
export function InvoiceQR({ value, size = 112 }) {
  const src = useMemo(() => {
    if (!value) return "";
    try {
      return qrImageUrl(value, size);
    } catch {
      return "";
    }
  }, [value, size]);

  if (!src) {
    return (
      <span
        className="invoice-qr invoice-qr--fallback"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        QR
      </span>
    );
  }

  return (
    <img
      className="invoice-qr"
      src={src}
      alt="QR استعلام اصالت فاکتور"
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
    />
  );
}

/**
 * بلوک «کد اصالت» که در فاکتور خریدار و ادمین نمایش داده می‌شود.
 * QR به صفحهٔ استعلام روی خود سایت اشاره می‌کند.
 */
export default function InvoiceStamp({ order, compact = false }) {
  const [sig, setSig] = useState("");

  useEffect(() => {
    let alive = true;
    setSig("");
    invoiceSignature(order)
      .then((value) => {
        if (alive) setSig(value);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [order]);

  const qrSize = compact ? 92 : 112;
  const verifyUrl = sig ? invoiceVerifyUrl(order, sig, order?.phone) : "";
  const shortUrl = verifyUrl.replace(/^https?:\/\//, "");

  return (
    <div className={`invoice-stamp${compact ? " invoice-stamp--compact" : ""}`}>
      <div className="invoice-stamp-qr">
        <InvoiceQR value={verifyUrl} size={qrSize} />
      </div>
      <div className="invoice-stamp-body">
        <p className="invoice-stamp-title">کد اصالت فاکتور</p>
        <strong className="invoice-stamp-code" dir="ltr">
          {sig ? formatInvoiceSignature(sig) : "…"}
        </strong>
        {shortUrl ? (
          <p className="invoice-stamp-url" dir="ltr">
            {shortUrl}
          </p>
        ) : null}
        <p className="invoice-stamp-note">
          برای استعلام اصالت، QR را با دوربین گوشی اسکن کنید یا آدرس بالا را باز
          کنید. اطلاعات سفارش در سایت مرجع است و با نسخهٔ چاپ‌شده قابل تطبیق است.
        </p>
      </div>
    </div>
  );
}