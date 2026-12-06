import { useEffect, useState } from "react";
import { Save, RefreshCw, Store } from "lucide-react";
import { Field } from "../ui";
import { faError, fetchSiteSettings, updateSiteSettings } from "../api";

const TEXT_FIELDS = [
  { key: "title", label: "نام فروشگاه", placeholder: "آوای انعکاس" },
  { key: "phone_support", label: "شماره تماس پشتیبانی", placeholder: "021-66700000", mono: true },
  { key: "email_support", label: "ایمیل فروشگاه", placeholder: "info@avayenekas.com", mono: true },
  { key: "instagram_url", label: "لینک اینستاگرام", placeholder: "https://instagram.com/...", mono: true },
  { key: "telegram_url", label: "لینک تلگرام", placeholder: "https://t.me/...", mono: true },
  { key: "whatsapp_number", label: "شماره واتساپ", placeholder: "09121234567", mono: true },
];

const NUMBER_FIELDS = [
  { key: "free_shipping_threshold", label: "سقف ارسال رایگان (تومان)" },
  { key: "default_shipping_cost", label: "هزینه ارسال پیش‌فرض (تومان)" },
  { key: "vat_percent", label: "درصد مالیات بر ارزش افزوده" },
];

export default function SiteSettings() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchSiteSettings();
      setForm({
        title: data?.title || "",
        description: data?.description || "",
        phone_support: data?.phone_support || "",
        email_support: data?.email_support || "",
        address: data?.address || "",
        instagram_url: data?.instagram_url || "",
        telegram_url: data?.telegram_url || "",
        whatsapp_number: data?.whatsapp_number || "",
        free_shipping_threshold: data?.free_shipping_threshold ?? 0,
        default_shipping_cost: data?.default_shipping_cost ?? 0,
        vat_percent: data?.vat_percent ?? 0,
      });
    } catch (err) {
      setError(faError(err, "دریافت تنظیمات فروشگاه ناموفق بود"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setField = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
    setSaved("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    setSaved("");
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description,
        phone_support: form.phone_support.trim(),
        email_support: form.email_support.trim(),
        address: form.address,
        instagram_url: form.instagram_url.trim(),
        telegram_url: form.telegram_url.trim(),
        whatsapp_number: form.whatsapp_number.trim(),
        free_shipping_threshold: Number(form.free_shipping_threshold) || 0,
        default_shipping_cost: Number(form.default_shipping_cost) || 0,
        vat_percent: Number(form.vat_percent) || 0,
      };
      const updated = await updateSiteSettings(payload);
      setForm((prev) => ({ ...prev, ...updated }));
      setSaved("تنظیمات فروشگاه با موفقیت ذخیره شد ✓");
    } catch (err) {
      setError(faError(err, "ذخیره تنظیمات ناموفق بود"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <div className="spinner" role="status" aria-label="در حال بارگذاری" />
      </div>
    );
  }

  if (!form) {
    return (
      <div className="card">
        <p className="form-error">{error || "دریافت تنظیمات ممکن نشد"}</p>
        <button type="button" className="btn btn-primary" onClick={load}>
          <RefreshCw size={15} /> تلاش مجدد
        </button>
      </div>
    );
  }

  return (
    <form className="card settings-card" onSubmit={submit}>
      <div className="section-head">
        <Store size={18} />
        <div>
          <h2>اطلاعات فروشگاه</h2>
          <p className="muted small">این اطلاعات در فاکتورها و بخش‌های عمومی سایت نمایش داده می‌شود.</p>
        </div>
      </div>

      <div className="field-grid">
        {TEXT_FIELDS.map((field) => (
          <Field key={field.key} label={field.label}>
            <input
              className={field.mono ? "mono" : undefined}
              dir={field.mono ? "ltr" : undefined}
              value={form[field.key]}
              onChange={setField(field.key)}
              placeholder={field.placeholder}
              disabled={saving}
            />
          </Field>
        ))}
      </div>

      <Field label="توضیحات فروشگاه">
        <textarea
          rows={2}
          value={form.description}
          onChange={setField("description")}
          disabled={saving}
          placeholder="مرجع تخصصی تجهیزات صوتی و استودیویی"
        />
      </Field>

      <Field label="آدرس فروشگاه">
        <textarea
          rows={3}
          value={form.address}
          onChange={setField("address")}
          disabled={saving}
          placeholder="تهران، خیابان ..."
        />
      </Field>

      <div className="field-grid">
        {NUMBER_FIELDS.map((field) => (
          <Field key={field.key} label={field.label}>
            <input
              type="number"
              min="0"
              className="mono"
              value={form[field.key]}
              onChange={setField(field.key)}
              disabled={saving}
            />
          </Field>
        ))}
      </div>

      {error && <p className="form-error">{error}</p>}
      {saved && <p className="form-success">{saved}</p>}

      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? <RefreshCw size={16} className="spin" /> : <Save size={16} />}
        {saving ? "در حال ذخیره..." : "ذخیره تغییرات"}
      </button>
    </form>
  );
}
