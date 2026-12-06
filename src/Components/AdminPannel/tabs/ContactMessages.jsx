import { useEffect, useMemo, useState } from "react";
import { Mail, MailOpen, RefreshCw, Trash2, MailCheck, Inbox } from "lucide-react";
import { Modal } from "../ui";
import { faDate, num, cx } from "../utils";
import {
  faError,
  fetchContactMessages,
  updateContactMessage,
  deleteContactMessage,
} from "../api";

const FILTERS = [
  { key: "all", label: "همه" },
  { key: "pending", label: "بدون پاسخ" },
  { key: "responded", label: "پاسخ داده شده" },
];

export default function ContactMessages() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [filter, setFilter] = useState("all");
  const [detail, setDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchContactMessages());
    } catch (err) {
      setError(faError(err, "دریافت پیام‌های تماس ناموفق بود"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (filter === "pending") return items.filter((item) => !item.is_responded);
    if (filter === "responded") return items.filter((item) => item.is_responded);
    return items;
  }, [items, filter]);

  const toggleResponded = async (item) => {
    setBusyId(item.id);
    setError("");
    setFeedback("");
    try {
      const updated = await updateContactMessage(item.id, { is_responded: !item.is_responded });
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, ...updated } : row)));
      setDetail((prev) => (prev && prev.id === item.id ? { ...prev, ...updated } : prev));
      setFeedback("وضعیت پاسخ‌گویی به‌روزرسانی شد ✓");
    } catch (err) {
      setError(faError(err, "تغییر وضعیت پیام ناموفق بود"));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      await deleteContactMessage(deleteTarget.id);
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDetail((prev) => (prev && prev.id === deleteTarget.id ? null : prev));
      setFeedback("پیام حذف شد ✓");
      setDeleteTarget(null);
    } catch (err) {
      setError(faError(err, "حذف پیام ناموفق بود"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
          <button
            type="button"
            className="btn btn-ghost btn--sm"
            onClick={load}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "spin" : undefined} /> به‌روزرسانی
          </button>
          <div className="special-tabs" style={{ margin: 0 }}>
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={cx("special-tab", filter === item.key && "is-active")}
                onClick={() => setFilter(item.key)}
              >
                <span className="special-tab-label">{item.label}</span>
                <span className="special-tab-count">
                  {num(
                    item.key === "all"
                      ? items.length
                      : item.key === "pending"
                        ? items.filter((row) => !row.is_responded).length
                        : items.filter((row) => row.is_responded).length,
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}
      {feedback && <p className="form-success">{feedback}</p>}

      <div className="card table-card">
        <div className="table-card-header">
          <h2>پیام‌های تماس با ما ({num(items.length)})</h2>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>فرستنده</th>
                <th>موضوع</th>
                <th>متن پیام</th>
                <th>تاریخ</th>
                <th>وضعیت</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="empty-row"><RefreshCw size={14} className="spin" /> در حال بارگذاری...</td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-row">پیامی در این بخش وجود ندارد</td>
                </tr>
              )}
              {!loading && filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <p className="bold small">{item.name}</p>
                    <p className="mono muted small" dir="ltr">{item.phone || item.email || "—"}</p>
                  </td>
                  <td className="bold small">{item.subject}</td>
                  <td className="small cell-wide">
                    {String(item.message || "").length > 70
                      ? String(item.message).slice(0, 70) + "…"
                      : item.message}
                  </td>
                  <td className="mono muted small">{faDate(item.created_at)}</td>
                  <td>
                    <span className={cx("badge", item.is_responded ? "badge--success" : "badge--warning")}>
                      {item.is_responded ? <MailCheck size={13} /> : <Inbox size={13} />}
                      {item.is_responded ? "پاسخ داده شده" : "در انتظار پاسخ"}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setDetail(item)}
                      >
                        مشاهده
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={busyId === item.id}
                        onClick={() => toggleResponded(item)}
                        title={item.is_responded ? "برگرداندن به حالت بدون پاسخ" : "علامت‌گذاری به‌عنوان پاسخ داده شده"}
                        aria-label="تغییر وضعیت پاسخ"
                      >
                        {busyId === item.id
                          ? <RefreshCw size={14} className="spin" />
                          : item.is_responded ? <Mail size={14} /> : <MailOpen size={14} />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => setDeleteTarget(item)}
                        aria-label="حذف پیام"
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

      {detail && (
        <Modal title={"پیام از " + detail.name} onClose={() => setDetail(null)}>
          <div className="detail-list">
            <div className="detail-row"><span className="muted">موضوع</span><span className="bold">{detail.subject}</span></div>
            <div className="detail-row"><span className="muted">تلفن</span><span className="mono" dir="ltr">{detail.phone || "—"}</span></div>
            <div className="detail-row"><span className="muted">ایمیل</span><span className="mono small" dir="ltr">{detail.email || "—"}</span></div>
            <div className="detail-row"><span className="muted">تاریخ</span><span className="mono small">{faDate(detail.created_at)}</span></div>
          </div>
          <div className="message-body">{detail.message}</div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => toggleResponded(detail)}
              disabled={busyId === detail.id}
            >
              <MailCheck size={15} />
              {detail.is_responded ? "علامت‌گذاری به‌عنوان بدون پاسخ" : "علامت‌گذاری به‌عنوان پاسخ داده شده"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>
              بستن
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <Modal title="حذف پیام تماس" onClose={() => !deleting && setDeleteTarget(null)}>
          <p className="muted" style={{ marginBottom: 20 }}>
            پیام «{deleteTarget.subject}» برای همیشه حذف می‌شود. این عمل قابل بازگشت نیست.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-danger btn-block" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "در حال حذف..." : "حذف پیام"}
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
