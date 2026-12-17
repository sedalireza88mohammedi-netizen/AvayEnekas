import { useEffect, useMemo, useState } from "react";
import {
  Search, ChevronDown, FileText, ShieldCheck, Save, RefreshCw, Eye, Check, X,
} from "lucide-react";
import { Badge, Field } from "../ui";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "../constants";
import { faError, updateSiteSettings } from "../api";
import { toman, num } from "../utils";
import InvoiceModal from "./InvoiceModal";
import InvoiceDocument from "../../Invoice/InvoiceDocument";
import { InvoiceQR } from "../../Invoice/InvoiceStamp";
import { loadInvoiceConfig, saveInvoiceConfig, DEFAULT_INVOICE_CONFIG } from "../../Invoice/invoiceConfig";
import useInvoiceSignature from "../../Invoice/useInvoiceSignature";
import {
  invoiceSignature,
  signaturesMatch,
  formatInvoiceSignature,
  normalizeSignatureInput,
  invoiceVerifyUrl,
} from "../../../invoiceSecurity";

const SUB_TABS = [
  { key: "list", label: "لیست فاکتورها" },
  { key: "edit", label: "ویرایش اطلاعات فاکتور" },
  { key: "verify", label: "اصالت‌سنجی فاکتور" },
];

const SAMPLE_ORDER = {
  id: "نمونه",
  date: "1405/09/25",
  customer: "خریدار نمونه",
  phone: "09120000000",
  email: "customer@example.com",
  address: "تهران، خیابان نمونه، پلاک ۱۲",
  raw_total: 4800000,
  discount_amount: 200000,
  coupon_code: "AVAYE10",
  shipping_cost: 0,
  shipping_method: "پست پیشتاز",
  total: 4600000,
  status: "در انتظار پردازش",
  payment: "پرداخت شده",
  customer_notes: "پیش از ارسال تماس گرفته شود.",
  order_items: [
    { id: 1, product: 0, product_name: "هدفون استودیویی حرفه‌ای", variant_title: "مشکی", price: 4800000, quantity: 1, subtotal: 4800000 },
  ],
};

const STORE_FIELDS = [
  { key: "title", label: "نام فروشگاه", mono: false },
  { key: "description", label: "شعار / معرفی کوتاه", mono: false },
  { key: "phone_support", label: "تلفن پشتیبانی", mono: true },
  { key: "email_support", label: "ایمیل پشتیبانی", mono: true },
  { key: "address", label: "نشانی فروشگاه", mono: false, wide: true },
  { key: "instagram_url", label: "اینستاگرام", mono: true },
  { key: "telegram_url", label: "تلگرام", mono: true },
  { key: "whatsapp_number", label: "واتساپ", mono: true },
];

const TEXT_FIELDS = [
  { key: "thanksTitle", label: "عنوان کارت تشکر" },
  { key: "thanksText", label: "متن تشکر از خریدار", rows: 3 },
  { key: "warrantyTitle", label: "عنوان ضمانت" },
  { key: "warrantyText", label: "متن ضمانت", rows: 2 },
  { key: "footerNote", label: "متن فوتر فاکتور" },
];

function PreviewInvoice({ order, settings, config }) {
  const safeOrder = order || SAMPLE_ORDER;
  const signature = useInvoiceSignature(order ? order : null);
  return (
    <div className="invoice-editor-preview">
      <InvoiceDocument
        order={safeOrder}
        settings={settings}
        invoiceConfig={config}
        signature={order ? signature : "SAMPLE0000000000000"}
      />
    </div>
  );
}

export default function Invoices({ orders, settings, onSettingsUpdated }) {
  const [sub, setSub] = useState("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("همه");
  const [paymentFilter, setPaymentFilter] = useState("همه");
  const [selected, setSelected] = useState(null);

  const [config, setConfig] = useState(() => loadInvoiceConfig());
  const [storeForm, setStoreForm] = useState({});
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingStore, setSavingStore] = useState(false);
  const [editMessage, setEditMessage] = useState("");
  const [editError, setEditError] = useState("");

  const [verifyCode, setVerifyCode] = useState("");
  const [verifyPhone, setVerifyPhone] = useState("");
  const [verifySig, setVerifySig] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState("");

  useEffect(() => {
    setStoreForm({
      title: settings?.title || "",
      description: settings?.description || "",
      phone_support: settings?.phone_support || "",
      email_support: settings?.email_support || "",
      address: settings?.address || "",
      instagram_url: settings?.instagram_url || "",
      telegram_url: settings?.telegram_url || "",
      whatsapp_number: settings?.whatsapp_number || "",
      vat_percent: settings?.vat_percent ?? 0,
    });
  }, [settings]);

  useEffect(() => {
    const refresh = () => setConfig(loadInvoiceConfig());
    window.addEventListener("invoice-config-updated", refresh);
    return () => window.removeEventListener("invoice-config-updated", refresh);
  }, []);

  const filtered = useMemo(() => (orders || []).filter((o) => {
    const term = search.trim().toLowerCase();
    const matchSearch =
      !term ||
      String(o.id || "").toLowerCase().includes(term) ||
      String(o.customer || "").toLowerCase().includes(term) ||
      String(o.phone || "").includes(term) ||
      String(o.tracking_code || "").toLowerCase().includes(term);
    const matchStatus = statusFilter === "همه" || o.status === statusFilter;
    const matchPayment = paymentFilter === "همه" || o.payment === paymentFilter;
    return matchSearch && matchStatus && matchPayment;
  }), [orders, search, statusFilter, paymentFilter]);

  const previewSettings = useMemo(() => ({
    ...(settings || {}),
    ...storeForm,
    vat_percent: Number(storeForm.vat_percent) || 0,
  }), [settings, storeForm]);

  const setConfigField = (key) => (event) => {
    setConfig((prev) => ({ ...prev, [key]: event.target.value }));
    setEditMessage("");
  };

  const handleSaveConfig = () => {
    setSavingConfig(true);
    setEditError("");
    try {
      const saved = saveInvoiceConfig(config);
      setConfig(saved);
      setEditMessage("متن‌های فاکتور ذخیره شد.");
    } catch {
      setEditError("ذخیرهٔ متن‌های فاکتور ممکن نشد.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveStore = async () => {
    setSavingStore(true);
    setEditError("");
    setEditMessage("");
    try {
      const payload = {
        title: storeForm.title.trim(),
        description: storeForm.description || "",
        phone_support: storeForm.phone_support.trim(),
        email_support: storeForm.email_support.trim(),
        address: storeForm.address || "",
        instagram_url: storeForm.instagram_url.trim(),
        telegram_url: storeForm.telegram_url.trim(),
        whatsapp_number: storeForm.whatsapp_number.trim(),
        vat_percent: Number(storeForm.vat_percent) || 0,
      };
      const updated = await updateSiteSettings(payload);
      if (onSettingsUpdated) onSettingsUpdated(updated || payload);
      setEditMessage("اطلاعات سربرگ و تماس فاکتور ذخیره شد و برای همهٔ مشتریان اعمال می‌شود.");
    } catch (err) {
      setEditError(faError(err, "ذخیرهٔ اطلاعات فروشگاه ناموفق بود."));
    } finally {
      setSavingStore(false);
    }
  };

  const handleVerify = async () => {
    const cleanCode = String(verifyCode || "").trim();
    if (!cleanCode) {
      setVerifyError("کد فاکتور را وارد یا از لیست انتخاب کنید.");
      return;
    }
    setVerifyBusy(true);
    setVerifyError("");
    setVerifyResult(null);
    try {
      const order = (orders || []).find((o) => String(o.id) === cleanCode);
      if (!order) throw new Error("not-found");
      const actual = await invoiceSignature(order);
      const typed = normalizeSignatureInput(verifySig);
      setVerifyResult({
        order,
        actual,
        expected: typed,
        checked: Boolean(typed),
        matched: typed ? signaturesMatch(actual, typed) : null,
      });
    } catch {
      setVerifyError("سفارشی با این کد در لیست سفارش‌ها پیدا نشد.");
    } finally {
      setVerifyBusy(false);
    }
  };

  const handlePickOrderForVerify = (event) => {
    const code = event.target.value;
    setVerifyCode(code);
    setVerifyResult(null);
    setVerifyError("");
    const order = (orders || []).find((o) => String(o.id) === code);
    setVerifyPhone(order?.phone || "");
  };

  const verifyUrl = verifyResult
    ? invoiceVerifyUrl(verifyResult.order, verifyResult.actual, verifyResult.order.phone)
    : "";

  const modalOrder = selected;
  const selectedLive = modalOrder
    ? (orders || []).find((o) => String(o.id) === String(modalOrder.id)) || modalOrder
    : null;

  return (
    <div className="stack invoices-tab">
      <div className="toolbar">
        <div className="sub-tabs" role="tablist" aria-label="بخش‌های فاکتور">
          {SUB_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={sub === tab.key}
              className={`sub-tab${sub === tab.key ? " is-active" : ""}`}
              onClick={() => setSub(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {sub === "list" && (
        <>
          <div className="toolbar">
            <div className="toolbar-filters">
              <div className="search-box">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="جستجوی کد فاکتور، نام خریدار، شماره یا کد رهگیری..."
                />
              </div>
              <div className="select-box">
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option>همه</option>
                  {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
                <ChevronDown size={15} />
              </div>
              <div className="select-box">
                <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
                  <option>همه</option>
                  {PAYMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
                <ChevronDown size={15} />
              </div>
            </div>
          </div>

          <div className="card table-card">
            <div className="table-card-header">
              <h2>فاکتورها ({num(filtered.length)})</h2>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>شماره فاکتور</th>
                    <th>خریدار</th>
                    <th>تاریخ</th>
                    <th>اقلام</th>
                    <th>مبلغ نهایی</th>
                    <th>پرداخت</th>
                    <th>وضعیت</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((o) => (
                    <tr key={o.id}>
                      <td className="mono bold">{o.id}</td>
                      <td>
                        <p>{o.customer}</p>
                        {o.phone && <p className="mono muted small" dir="ltr">{o.phone}</p>}
                      </td>
                      <td className="mono muted">{o.date}</td>
                      <td className="mono muted">{num(o.items)}</td>
                      <td className="mono bold">{toman(o.total)}</td>
                      <td><Badge status={o.payment} /></td>
                      <td><Badge status={o.status} /></td>
                      <td>
                        <button type="button" className="link-btn" onClick={() => setSelected(o)}>
                          <FileText size={14} aria-hidden="true" /> مشاهده فاکتور
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={8} className="empty-row">فاکتوری با این مشخصات پیدا نشد</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {sub === "edit" && (
        <div className="invoice-editor">
          <div className="card invoice-editor-form">
            <div className="section-head">
              <FileText size={18} />
              <div>
                <h2>اطلاعات سربرگ و تماس فاکتور</h2>
                <p className="muted small">
                  این اطلاعات روی سرور ذخیره می‌شود و در فاکتور همهٔ مشتریان و صفحهٔ استعلام نمایش داده می‌شود.
                </p>
              </div>
            </div>

            <div className="field-grid">
              {STORE_FIELDS.map((field) => (
                <Field key={field.key} label={field.label}>
                  <input
                    className={field.mono ? "mono" : undefined}
                    dir={field.mono ? "ltr" : undefined}
                    value={storeForm[field.key] ?? ""}
                    onChange={(e) => {
                      setStoreForm((prev) => ({ ...prev, [field.key]: e.target.value }));
                      setEditMessage("");
                    }}
                    disabled={savingStore}
                  />
                </Field>
              ))}
              <Field label="درصد مالیات بر ارزش افزوده">
                <input
                  type="number"
                  min="0"
                  className="mono"
                  value={storeForm.vat_percent ?? 0}
                  onChange={(e) => setStoreForm((prev) => ({ ...prev, vat_percent: e.target.value }))}
                  disabled={savingStore}
                />
              </Field>
            </div>

            <button type="button" className="btn btn-primary" onClick={handleSaveStore} disabled={savingStore}>
              {savingStore ? <RefreshCw size={15} className="spin" /> : <Save size={15} />}
              {savingStore ? "در حال ذخیره..." : "ذخیرهٔ اطلاعات سربرگ"}
            </button>

            <hr className="invoice-editor-sep" />

            <div className="section-head">
              <Eye size={18} />
              <div>
                <h2>متن‌های تشکر، ضمانت و فوتر فاکتور</h2>
                <p className="muted small">
                  این متن‌ها در همین مرورگر (دستگاه ادمین) ذخیره می‌شوند و در پیش‌نمایش و فاکتورهایی که از این دستگاه صادر/دانلود می‌شوند اعمال می‌گردند.
                </p>
              </div>
            </div>

            <div className="field-grid">
              {TEXT_FIELDS.map((field) => (
                <Field key={field.key} label={field.label}>
                  {field.rows ? (
                    <textarea
                      rows={field.rows}
                      value={config[field.key] ?? ""}
                      onChange={setConfigField(field.key)}
                      disabled={savingConfig}
                    />
                  ) : (
                    <input
                      value={config[field.key] ?? ""}
                      onChange={setConfigField(field.key)}
                      disabled={savingConfig}
                    />
                  )}
                </Field>
              ))}
            </div>

            <div className="invoice-editor-actions">
              <button type="button" className="btn btn-primary" onClick={handleSaveConfig} disabled={savingConfig}>
                {savingConfig ? <RefreshCw size={15} className="spin" /> : <Save size={15} />}
                {savingConfig ? "در حال ذخیره..." : "ذخیرهٔ متن‌های فاکتور"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setConfig({ ...DEFAULT_INVOICE_CONFIG });
                  setEditMessage("");
                }}
              >
                بازگردانی متن‌های پیش‌فرض
              </button>
            </div>
            {editError && <p className="form-error">{editError}</p>}
            {editMessage && <p className="form-success">{editMessage}</p>}
          </div>

          <div className="invoice-editor-preview-wrap">
            <h2 className="section-title">پیش‌نمایش زندهٔ فاکتور</h2>
            <PreviewInvoice order={null} settings={previewSettings} config={config} />
          </div>
        </div>
      )}

      {sub === "verify" && (
        <div className="card invoice-verify-card">
          <div className="section-head">
            <ShieldCheck size={18} />
            <div>
              <h2>اصالت‌سنجی سفارش و فاکتور</h2>
              <p className="muted small">
                کد فاکتور را انتخاب یا وارد کنید تا کد اصالت رسمی محاسبه شود؛ سپس کد اصالت درج‌شده روی فاکتور را وارد کنید تا تطابق بررسی شود.
              </p>
            </div>
          </div>

          <div className="field-grid">
            <Field label="انتخاب سریع از سفارش‌ها">
              <select value={verifyCode} onChange={handlePickOrderForVerify}>
                <option value="">— انتخاب سفارش —</option>
                {(orders || []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} — {o.customer} — {o.date}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="کد فاکتور">
              <input
                className="mono"
                dir="ltr"
                value={verifyCode}
                onChange={(e) => { setVerifyCode(e.target.value); setVerifyResult(null); }}
                placeholder="مثلاً 1024"
              />
            </Field>
          </div>

          {verifyPhone ? (
            <p className="muted small">شمارهٔ ثبت‌شدهٔ خریدار: <span className="mono" dir="ltr">{verifyPhone}</span></p>
          ) : null}

          <Field label="کد اصالت درج‌شده روی فاکتور (اختیاری — برای بررسی تطابق)">
            <input
              className="mono"
              dir="ltr"
              value={verifySig}
              onChange={(e) => { setVerifySig(e.target.value); setVerifyResult(null); }}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
            />
          </Field>

          <div className="invoice-editor-actions">
            <button type="button" className="btn btn-primary" onClick={handleVerify} disabled={verifyBusy}>
              {verifyBusy ? <RefreshCw size={15} className="spin" /> : <ShieldCheck size={15} />}
              {verifyBusy ? "در حال بررسی..." : "بررسی اصالت"}
            </button>
          </div>

          {verifyError && <p className="form-error">{verifyError}</p>}

          {verifyResult && (
            <div className="invoice-verify-result">
              {verifyResult.checked ? (
                verifyResult.matched ? (
                  <div className="verify-result is-valid">
                    <strong><Check size={15} /> فاکتور معتبر است</strong>
                    <p>کد اصالت واردشده با اطلاعات رسمی این سفارش تطابق کامل دارد.</p>
                  </div>
                ) : (
                  <div className="verify-result is-invalid">
                    <strong><X size={15} /> کد اصالت مطابقت ندارد</strong>
                    <p>کد واردشده با کد محاسبه‌شده از اطلاعات رسمی سفارش یکسان نیست.</p>
                  </div>
                )
              ) : (
                <div className="verify-result is-info">
                  <strong>کد اصالت رسمی این سفارش</strong>
                  <p>برای بررسی دست‌کاری‌نشدن نسخهٔ چاپی، کد روی فاکتور را وارد کنید.</p>
                </div>
              )}

              <div className="invoice-verify-facts">
                <div><span className="muted small">شماره فاکتور</span><b className="mono">{verifyResult.order.id}</b></div>
                <div><span className="muted small">خریدار</span><b>{verifyResult.order.customer}</b></div>
                <div><span className="muted small">تاریخ</span><b className="mono">{verifyResult.order.date}</b></div>
                <div><span className="muted small">مبلغ نهایی</span><b className="mono">{toman(verifyResult.order.total)}</b></div>
                <div><span className="muted small">وضعیت سفارش</span><b><Badge status={verifyResult.order.status} /></b></div>
                <div><span className="muted small">وضعیت پرداخت</span><b><Badge status={verifyResult.order.payment} /></b></div>
                {verifyResult.expected ? (
                  <div><span className="muted small">کد اصالت واردشده</span><b className="mono" dir="ltr">{formatInvoiceSignature(verifyResult.expected)}</b></div>
                ) : null}
                <div><span className="muted small">کد اصالت محاسبه‌شده</span><b className="mono" dir="ltr">{formatInvoiceSignature(verifyResult.actual)}</b></div>
              </div>

              <div className="invoice-verify-qr">
                <InvoiceQR value={verifyUrl} size={128} />
                <div>
                  <strong>لینک استعلام عمومی فاکتور</strong>
                  <p className="mono small" dir="ltr" style={{ wordBreak: "break-all" }}>{verifyUrl}</p>
                  <p className="muted small">این لینک همان آدرس داخل QR فاکتور است؛ با اسکن آن، خریدار می‌تواند اصالت را ببیند و فاکتور را دانلود کند.</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedLive && (
        <InvoiceModal
          order={selectedLive}
          settings={previewSettings}
          invoiceConfig={config}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
