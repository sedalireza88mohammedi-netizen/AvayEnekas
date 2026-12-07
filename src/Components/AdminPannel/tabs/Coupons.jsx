import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, RefreshCw, Ticket, Search } from "lucide-react";
import { Field, Modal } from "../ui";
import { num, toman, faDate, cx } from "../utils";
import { faError, fetchCoupons, createCoupon, updateCoupon, deleteCoupon } from "../api";

const EMPTY_FORM = {
  code: "",
  discount_type: "percent",
  discount_value: "",
  max_discount_amount: "",
  min_purchase_amount: "0",
  valid_from: "",
  valid_until: "",
  usage_limit: "",
  per_user_limit: "1",
  is_active: true,
};

const toInputValue = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const toIso = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const toNumberOrNull = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isNaN(parsed) ? null : parsed;
};

export default function Coupons() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchCoupons());
    } catch (err) {
      setError(faError(err, "دریافت کوپن‌ها ناموفق بود"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => String(item.code || "").toLowerCase().includes(term));
  }, [items, search]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setModal({ mode: "add" });
  };

  const openEdit = (item) => {
    setForm({
      code: item.code || "",
      discount_type: item.discount_type || "percent",
      discount_value: String(item.discount_value ?? ""),
      max_discount_amount: item.max_discount_amount == null ? "" : String(item.max_discount_amount),
      min_purchase_amount: String(item.min_purchase_amount ?? 0),
      valid_from: toInputValue(item.valid_from),
      valid_until: toInputValue(item.valid_until),
      usage_limit: item.usage_limit == null ? "" : String(item.usage_limit),
      per_user_limit: String(item.per_user_limit ?? 1),
      is_active: Boolean(item.is_active),
    });
    setFormError("");
    setModal({ mode: "edit", item });
  };

  const setField = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async () => {
    if (!form.code.trim()) {
      setFormError("کد کوپن الزامی است");
      return;
    }
    const value = toNumberOrNull(form.discount_value);
    if (!value || value <= 0) {
      setFormError("مقدار تخفیف باید بزرگ‌تر از صفر باشد");
      return;
    }
    if (form.discount_type === "percent" && value > 100) {
      setFormError("درصد تخفیف نمی‌تواند بیش از ۱۰۰ باشد");
      return;
    }
    const from = toIso(form.valid_from);
    const until = toIso(form.valid_until);
    if (from && until && new Date(until) <= new Date(from)) {
      setFormError("تاریخ پایان باید بعد از تاریخ شروع باشد");
      return;
    }

    const payload = {
      code: form.code.trim(),
      discount_type: form.discount_type,
      discount_value: value,
      max_discount_amount: toNumberOrNull(form.max_discount_amount),
      min_purchase_amount: toNumberOrNull(form.min_purchase_amount) || 0,
      ...(from ? { valid_from: from } : {}),
      valid_until: until,
      usage_limit: toNumberOrNull(form.usage_limit),
      per_user_limit: toNumberOrNull(form.per_user_limit) || 1,
      is_active: Boolean(form.is_active),
    };

    setSubmitting(true);
    setFormError("");
    try {
      if (modal.mode === "add") {
        const created = await createCoupon(payload);
        setItems((prev) => [created, ...prev]);
        setFeedback("کوپن جدید ساخته شد ✓");
      } else {
        const updated = await updateCoupon(modal.item.id, payload);
        setItems((prev) => prev.map((item) => (item.id === modal.item.id ? updated : item)));
        setFeedback("کوپن به‌روزرسانی شد ✓");
      }
      setModal(null);
    } catch (err) {
      setFormError(faError(err, "ذخیره کوپن ناموفق بود"));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      await deleteCoupon(deleteTarget.id);
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback("کوپن حذف شد ✓");
      setDeleteTarget(null);
    } catch (err) {
      setError(faError(err, "حذف کوپن ناموفق بود"));
    } finally {
      setDeleting(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      const updated = await updateCoupon(item.id, { is_active: !item.is_active });
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
    } catch (err) {
      setError(faError(err, "تغییر وضعیت کوپن ناموفق بود"));
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="جستجوی کد کوپن..."
            />
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <Plus size={16} /> کوپن جدید
        </button>
      </div>

      {error && <p className="form-error">{error}</p>}
      {feedback && <p className="form-success">{feedback}</p>}

      <div className="card table-card">
        <div className="table-card-header">
          <h2>کوپن‌های تخفیف ({num(items.length)})</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>کد</th>
                <th>نوع تخفیف</th>
                <th>حداقل خرید</th>
                <th>سقف تخفیف</th>
                <th>استفاده</th>
                <th>اعتبار تا</th>
                <th>وضعیت</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="empty-row"><RefreshCw size={14} className="spin" /> در حال بارگذاری...</td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty-row">کوپنی ثبت نشده است</td>
                </tr>
              )}
              {!loading && filtered.map((item) => (
                <tr key={item.id}>
                  <td className="mono bold">{item.code}</td>
                  <td className="mono">
                    {item.discount_type === "percent"
                      ? `${num(item.discount_value)}٪`
                      : toman(item.discount_value)}
                  </td>
                  <td className="mono muted">{item.min_purchase_amount ? toman(item.min_purchase_amount) : "—"}</td>
                  <td className="mono muted">{item.max_discount_amount ? toman(item.max_discount_amount) : "—"}</td>
                  <td className="mono muted">
                    {num(item.used_count)}
                    {item.usage_limit ? " / " + num(item.usage_limit) : ""}
                  </td>
                  <td className="mono muted small">{item.valid_until ? faDate(item.valid_until) : "بدون محدودیت"}</td>
                  <td>
                    <button
                      type="button"
                      className={cx("badge", item.is_valid ? "badge--success" : "badge--neutral")}
                      onClick={() => toggleActive(item)}
                      title="تغییر وضعیت فعال/غیرفعال"
                    >
                      {item.is_valid ? "معتبر" : item.is_active ? "منقضی" : "غیرفعال"}
                    </button>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="icon-btn" onClick={() => openEdit(item)} aria-label={"ویرایش " + item.code}>
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={"حذف " + item.code}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title={modal.mode === "add" ? "کوپن تخفیف جدید" : "ویرایش کوپن " + modal.item.code} onClose={() => !submitting && setModal(null)}>
          {formError && <div className="inline-error"><span>{formError}</span></div>}
          <div className="field-grid">
            <Field label="کد کوپن">
              <input
                className="mono"
                dir="ltr"
                value={form.code}
                onChange={setField("code")}
                placeholder="SUMMER1404"
                disabled={submitting}
              />
            </Field>
            <Field label="نوع تخفیف">
              <select value={form.discount_type} onChange={setField("discount_type")} disabled={submitting}>
                <option value="percent">درصدی</option>
                <option value="fixed">مبلغ ثابت</option>
              </select>
            </Field>
          </div>

          <div className="field-grid">
            <Field label={form.discount_type === "percent" ? "درصد تخفیف" : "مبلغ تخفیف (تومان)"}>
              <input
                type="number"
                min="1"
                className="mono"
                value={form.discount_value}
                onChange={setField("discount_value")}
                disabled={submitting}
              />
            </Field>
            <Field label="سقف تخفیف (تومان، اختیاری)">
              <input
                type="number"
                min="0"
                className="mono"
                value={form.max_discount_amount}
                onChange={setField("max_discount_amount")}
                placeholder="بدون سقف"
                disabled={submitting}
              />
            </Field>
          </div>

          <div className="field-grid">
            <Field label="حداقل مبلغ خرید (تومان)">
              <input
                type="number"
                min="0"
                className="mono"
                value={form.min_purchase_amount}
                onChange={setField("min_purchase_amount")}
                disabled={submitting}
              />
            </Field>
            <Field label="سقف تعداد استفاده (اختیاری)">
              <input
                type="number"
                min="1"
                className="mono"
                value={form.usage_limit}
                onChange={setField("usage_limit")}
                placeholder="نامحدود"
                disabled={submitting}
              />
            </Field>
          </div>

          <div className="field-grid">
            <Field label="شروع اعتبار">
              <input type="datetime-local" className="mono" value={form.valid_from} onChange={setField("valid_from")} disabled={submitting} />
            </Field>
            <Field label="پایان اعتبار">
              <input type="datetime-local" className="mono" value={form.valid_until} onChange={setField("valid_until")} disabled={submitting} />
            </Field>
          </div>

          <div className="field-grid">
            <Field label="سهم هر کاربر">
              <input
                type="number"
                min="1"
                className="mono"
                value={form.per_user_limit}
                onChange={setField("per_user_limit")}
                disabled={submitting}
              />
            </Field>
            <Field label="وضعیت">
              <label className="radio-label">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(event) => setForm((prev) => ({ ...prev, is_active: event.target.checked }))}
                  disabled={submitting}
                />
                کوپن فعال باشد
              </label>
            </Field>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={submit} disabled={submitting}>
              <Ticket size={16} /> {submitting ? "در حال ذخیره..." : "ذخیره کوپن"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={submitting}>
              انصراف
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <Modal title="حذف کوپن" onClose={() => !deleting && setDeleteTarget(null)}>
          <p className="muted" style={{ marginBottom: 20 }}>
            کوپن <strong className="mono">{deleteTarget.code}</strong> برای همیشه حذف می‌شود. این عمل قابل بازگشت نیست.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-danger btn-block" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "در حال حذف..." : "حذف کوپن"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              انصراف
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
