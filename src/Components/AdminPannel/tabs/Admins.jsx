import { useEffect, useMemo, useState } from "react";
import {
  ShieldCheck, UserPlus, Pencil, Trash2, RefreshCw, Search, Eye, EyeOff,
} from "lucide-react";
import { Field, Modal } from "../ui";
import { cx, faDate } from "../utils";
import {
  createAdmin,
  demoteAdmin,
  faError,
  fetchAdmins,
  updateAdmin,
} from "../api";

const EMPTY_FORM = {
  name: "",
  phone: "",
  password: "",
  is_superuser: false,
  is_active: true,
};

export default function Admins({ currentAdmin }) {
  const canManage = Boolean(currentAdmin && currentAdmin.is_superuser);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [demoteTarget, setDemoteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchAdmins());
    } catch (err) {
      setError(faError(err, "دریافت فهرست مدیران ناموفق بود"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canManage) load();
    else setLoading(false);
  }, [canManage]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        String(item.name || "").toLowerCase().includes(term) ||
        String(item.phone || "").includes(term),
    );
  }, [items, search]);

  const isSelf = (item) =>
    Boolean(currentAdmin && (item.id === currentAdmin.id || item.phone === currentAdmin.phone));

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setShowPassword(false);
    setModal({ mode: "add" });
  };

  const openEdit = (item) => {
    setForm({
      name: item.name || "",
      phone: item.phone || "",
      password: "",
      is_superuser: Boolean(item.is_superuser),
      is_active: item.is_active !== false,
    });
    setFormError("");
    setShowPassword(false);
    setModal({ mode: "edit", admin: item });
  };

  const setField = (key) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async () => {
    if (!form.name.trim()) {
      setFormError("نام مدیر را وارد کنید");
      return;
    }
    if (!form.phone.trim()) {
      setFormError("شماره موبایل مدیر را وارد کنید");
      return;
    }
    if (modal.mode === "add" && form.password.length < 8) {
      setFormError("رمز عبور باید حداقل ۸ کاراکتر باشد");
      return;
    }
    if (form.password && form.password.length < 8) {
      setFormError("رمز عبور باید حداقل ۸ کاراکتر باشد");
      return;
    }

    setSubmitting(true);
    setFormError("");
    try {
      if (modal.mode === "add") {
        const created = await createAdmin({
          name: form.name.trim(),
          phone: form.phone.trim(),
          password: form.password,
          is_superuser: Boolean(form.is_superuser),
          is_active: true,
        });
        setItems((prev) => [created, ...prev]);
        setFeedback("مدیر جدید ساخته شد ✓");
      } else {
        const payload = {
          name: form.name.trim(),
          is_active: Boolean(form.is_active),
        };
        if (!isSelf(modal.admin)) payload.is_superuser = Boolean(form.is_superuser);
        if (form.password) payload.password = form.password;
        const updated = await updateAdmin(modal.admin.id, payload);
        setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        setFeedback("اطلاعات مدیر به‌روزرسانی شد ✓");
      }
      setModal(null);
    } catch (err) {
      setFormError(faError(err, "ذخیره اطلاعات مدیر ناموفق بود"));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDemote = async () => {
    if (!demoteTarget) return;
    setBusy(true);
    setError("");
    try {
      await demoteAdmin(demoteTarget.id);
      setItems((prev) =>
        prev.map((item) =>
          item.id === demoteTarget.id
            ? { ...item, is_staff: false, is_superuser: false }
            : item,
        ),
      );
      setFeedback("دسترسی مدیریتی این حساب برداشته شد ✓");
      setDemoteTarget(null);
    } catch (err) {
      setError(faError(err, "حذف دسترسی مدیر ناموفق بود"));
    } finally {
      setBusy(false);
    }
  };

  if (!canManage) {
    return (
      <div className="card">
        <div className="section-head">
          <ShieldCheck size={18} />
          <h2>مدیریت مدیران</h2>
        </div>
        <p className="muted small">
          فقط «مدیر ارشد» می‌تواند مدیر جدید اضافه کند یا دسترسی مدیران را تغییر دهد.
          برای این کار با حساب مدیر ارشد وارد شوید.
        </p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="جستجوی نام یا شماره مدیر..."
            />
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <UserPlus size={16} /> افزودن مدیر
        </button>
      </div>

      {error && <p className="form-error">{error}</p>}
      {feedback && <p className="form-success">{feedback}</p>}

      <div className="info-note">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          «مدیر ارشد» به همه بخش‌ها دسترسی دارد و می‌تواند مدیر اضافه کند.
          «مدیر» فقط می‌تواند محتوا و سفارش‌ها را مدیریت کند.
          اگر شماره واردشده از قبل مشتری باشد، همان حساب به مدیر ارتقا داده می‌شود.
        </span>
      </div>

      <div className="card table-card">
        <div className="table-card-header">
          <h2>حساب‌های مدیر ({filtered.length.toLocaleString("fa-IR")})</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>نام</th><th>شماره موبایل</th><th>سطح دسترسی</th><th>وضعیت</th><th>آخرین ورود</th><th></th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="empty-row">
                    <RefreshCw size={14} className="spin" /> در حال بارگذاری...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-row">مدیری با این مشخصات پیدا نشد</td>
                </tr>
              )}
              {!loading && filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <p className="bold">{item.name || "بدون نام"}</p>
                    {isSelf(item) && <span className="badge badge--neutral">شما</span>}
                  </td>
                  <td className="mono" dir="ltr">{item.phone}</td>
                  <td>
                    <span className={cx("badge", item.is_superuser ? "badge--success" : "badge--neutral")}>
                      {item.is_superuser ? "مدیر ارشد" : "مدیر"}
                    </span>
                  </td>
                  <td>
                    <span className={cx("badge", item.is_active === false ? "badge--danger" : "badge--success")}>
                      {item.is_active === false ? "غیرفعال" : "فعال"}
                    </span>
                  </td>
                  <td className="mono muted small">
                    {item.last_login ? faDate(item.last_login) : "هنوز وارد نشده"}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => openEdit(item)}
                        aria-label={"ویرایش " + (item.name || item.phone)}
                        title="ویرایش"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => setDemoteTarget(item)}
                        disabled={isSelf(item)}
                        aria-label={"حذف دسترسی " + (item.name || item.phone)}
                        title={isSelf(item) ? "حساب خودتان را نمی‌توانید حذف کنید" : "حذف دسترسی مدیریتی"}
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
        <Modal
          title={modal.mode === "add" ? "افزودن مدیر جدید" : "ویرایش مدیر"}
          onClose={() => !submitting && setModal(null)}
        >
          {formError && <div className="inline-error"><span>{formError}</span></div>}

          <div className="field-grid">
            <Field label="نام و نام خانوادگی">
              <input
                value={form.name}
                onChange={setField("name")}
                placeholder="مثلاً علی رضایی"
                disabled={submitting}
              />
            </Field>
            <Field label="شماره موبایل">
              <input
                className="mono"
                dir="ltr"
                value={form.phone}
                onChange={setField("phone")}
                placeholder="09xxxxxxxxx"
                disabled={submitting || modal.mode === "edit"}
              />
            </Field>
          </div>

          <Field label={modal.mode === "add" ? "رمز عبور" : "رمز عبور جدید (اختیاری)"}>
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                className="mono"
                dir="ltr"
                value={form.password}
                onChange={setField("password")}
                placeholder={modal.mode === "add" ? "حداقل ۸ کاراکتر" : "برای تغییر رمز پر کنید"}
                autoComplete="new-password"
                disabled={submitting}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "پنهان کردن رمز" : "نمایش رمز"}
                title={showPassword ? "پنهان کردن رمز" : "نمایش رمز"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </Field>

          {!isSelf(modal.admin || {}) && (
            <Field label="سطح دسترسی">
              <label className="radio-label">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_superuser)}
                  onChange={setField("is_superuser")}
                  disabled={submitting}
                />
                مدیر ارشد (دسترسی به مدیریت مدیران)
              </label>
            </Field>
          )}

          {modal.mode === "edit" && !isSelf(modal.admin || {}) && (
            <Field label="وضعیت حساب">
              <label className="radio-label">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_active)}
                  onChange={setField("is_active")}
                  disabled={submitting}
                />
                حساب فعال باشد
              </label>
            </Field>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={submit} disabled={submitting}>
              <ShieldCheck size={16} /> {submitting ? "در حال ذخیره..." : modal.mode === "add" ? "ساخت مدیر" : "ذخیره تغییرات"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={submitting}>
              انصراف
            </button>
          </div>
        </Modal>
      )}

      {demoteTarget && (
        <Modal title="حذف دسترسی مدیریتی" onClose={() => !busy && setDemoteTarget(null)}>
          <p className="muted" style={{ marginBottom: 20 }}>
            دسترسی مدیریتی <strong>{demoteTarget.name || demoteTarget.phone}</strong> برداشته می‌شود.
            حساب کاربری و سوابق آن باقی می‌ماند و او دیگر به پنل دسترسی ندارد.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-danger btn-block" onClick={confirmDemote} disabled={busy}>
              {busy ? "در حال انجام..." : "حذف دسترسی مدیر"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDemoteTarget(null)} disabled={busy}>
              انصراف
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
