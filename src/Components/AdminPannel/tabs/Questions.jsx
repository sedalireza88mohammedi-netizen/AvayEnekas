import { useEffect, useMemo, useState } from "react";
import { HelpCircle, MessageCircle, RefreshCw, Trash2, Check, X, Send } from "lucide-react";
import { Modal } from "../ui";
import { faDate, num, cx } from "../utils";
import {
  faError,
  fetchQuestions,
  answerQuestion,
  updateQuestion,
  deleteQuestion,
  deleteAnswer,
} from "../api";

const FILTERS = [
  { key: "all", label: "همه پرسش‌ها" },
  { key: "unanswered", label: "بدون پاسخ" },
];

export default function Questions() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [filter, setFilter] = useState("all");
  const [answerTarget, setAnswerTarget] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchQuestions());
    } catch (err) {
      setError(faError(err, "دریافت پرسش‌ها ناموفق بود"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (filter === "unanswered") {
      return items.filter((item) => !item.answers || item.answers.length === 0);
    }
    return items;
  }, [items, filter]);

  const unansweredCount = useMemo(
    () => items.filter((item) => !item.answers || item.answers.length === 0).length,
    [items],
  );

  const openAnswer = (question) => {
    setAnswerTarget(question);
    setAnswerText("");
    setError("");
  };

  const submitAnswer = async () => {
    if (!answerTarget) return;
    if (!answerText.trim()) {
      setError("متن پاسخ را وارد کنید");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const updated = await answerQuestion(answerTarget.id, answerText.trim());
      setItems((prev) => prev.map((item) => (item.id === answerTarget.id ? updated : item)));
      setAnswerTarget(null);
      setAnswerText("");
      setFeedback("پاسخ شما ثبت شد ✓");
    } catch (err) {
      setError(faError(err, "ثبت پاسخ ناموفق بود"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleApproved = async (question) => {
    setBusyId(question.id);
    setError("");
    try {
      const updated = await updateQuestion(question.id, { is_approved: !question.is_approved });
      setItems((prev) => prev.map((item) => (item.id === question.id ? updated : item)));
    } catch (err) {
      setError(faError(err, "تغییر وضعیت پرسش ناموفق بود"));
    } finally {
      setBusyId(null);
    }
  };

  const removeAnswer = async (question, answerId) => {
    setBusyId(answerId);
    setError("");
    try {
      await deleteAnswer(answerId);
      setItems((prev) =>
        prev.map((item) =>
          item.id === question.id
            ? { ...item, answers: item.answers.filter((answer) => answer.id !== answerId) }
            : item,
        ),
      );
      setFeedback("پاسخ حذف شد ✓");
    } catch (err) {
      setError(faError(err, "حذف پاسخ ناموفق بود"));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      await deleteQuestion(deleteTarget.id);
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback("پرسش حذف شد ✓");
      setDeleteTarget(null);
    } catch (err) {
      setError(faError(err, "حذف پرسش ناموفق بود"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-filters">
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
                  {num(item.key === "all" ? items.length : unansweredCount)}
                </span>
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="btn btn-ghost btn--sm" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin" : undefined} /> به‌روزرسانی
        </button>
      </div>

      {error && <p className="form-error">{error}</p>}
      {feedback && <p className="form-success">{feedback}</p>}

      {loading ? (
        <div className="card">
          <div className="spinner" role="status" aria-label="در حال بارگذاری" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="empty-row">پرسشی برای نمایش وجود ندارد</p>
      ) : (
        <div className="stack">
          {filtered.map((question) => {
            const answers = question.answers || [];
            return (
              <div key={question.id} className="card question-card">
                <div className="question-head">
                  <div className="question-meta">
                    <span className={cx("badge", question.is_approved ? "badge--success" : "badge--neutral")}>
                      {question.is_approved ? <Check size={13} /> : <HelpCircle size={13} />}
                      {question.is_approved ? "تأیید شده" : "در انتظار تأیید"}
                    </span>
                    <span className="muted small">
                      {question.product_name}
                      <span className="mono muted"> · {question.product_sku}</span>
                    </span>
                  </div>
                  <span className="mono muted small">{faDate(question.created_at)}</span>
                </div>

                <p className="question-user small muted">
                  <HelpCircle size={13} /> {question.user_name || "کاربر"} پرسید:
                </p>
                <p className="question-text">{question.question_text}</p>

                {answers.length > 0 && (
                  <div className="answer-list">
                    {answers.map((answer) => (
                      <div key={answer.id} className="answer-row">
                        <MessageCircle size={14} />
                        <div className="answer-body">
                          <p className="answer-author small muted">
                            {answer.user_name || "پاسخ"}
                            {answer.is_admin_answer ? " · پاسخ رسمی" : ""}
                          </p>
                          <p className="small">{answer.answer_text}</p>
                        </div>
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          disabled={busyId === answer.id}
                          onClick={() => removeAnswer(question, answer.id)}
                          aria-label="حذف پاسخ"
                          title="حذف پاسخ"
                        >
                          {busyId === answer.id ? <RefreshCw size={13} className="spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="modal-actions" style={{ marginTop: 14 }}>
                  <button type="button" className="btn btn-primary btn--sm" onClick={() => openAnswer(question)}>
                    <Send size={14} /> {answers.length ? "پاسخ جدید" : "پاسخ دادن"}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={busyId === question.id}
                    onClick={() => toggleApproved(question)}
                  >
                    {question.is_approved ? <X size={14} /> : <Check size={14} />}
                    {question.is_approved ? "لغو تأیید" : "تأیید نمایش"}
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    onClick={() => setDeleteTarget(question)}
                  >
                    <Trash2 size={14} /> حذف پرسش
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {answerTarget && (
        <Modal
          title={"پاسخ به پرسش «" + answerTarget.product_name + "»"}
          onClose={() => !submitting && setAnswerTarget(null)}
        >
          <p className="muted small" style={{ marginBottom: 12 }}>{answerTarget.question_text}</p>
          {error && <div className="inline-error"><span>{error}</span></div>}
          <textarea
            rows={4}
            value={answerText}
            onChange={(event) => setAnswerText(event.target.value)}
            placeholder="متن پاسخ رسمی فروشگاه..."
            disabled={submitting}
          />
          <div className="modal-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={submitAnswer} disabled={submitting}>
              <Send size={15} /> {submitting ? "در حال ارسال..." : "ثبت پاسخ"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setAnswerTarget(null)} disabled={submitting}>
              انصراف
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <Modal title="حذف پرسش" onClose={() => !deleting && setDeleteTarget(null)}>
          <p className="muted" style={{ marginBottom: 20 }}>
            پرسش «{deleteTarget.question_text}» به همراه پاسخ‌هایش برای همیشه حذف می‌شود.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-danger btn-block" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "در حال حذف..." : "حذف پرسش"}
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
