import {
  ArrowUpRight, ArrowDownRight, X, AlertTriangle, RefreshCw,
  CheckCircle2, Truck, Clock, XCircle,
} from "lucide-react";
import { cx, statusClass } from "./utils";

export function MeterBar({ level = 60 }) {
  const safeLevel = Math.max(0, Math.min(100, level));
  return (
    <div className="meter" role="presentation">
      <div className="meter-bar" style={{ width: safeLevel + "%" }} />
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, delta, positive, level, onClick }) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cx("stat-card", onClick && "stat-card--clickable")}
    >
      <div className="stat-card-top">
        <div className="stat-icon"><Icon size={18} /></div>
        {delta && (
          <span className={cx("stat-delta", positive ? "is-positive" : "is-negative")}>
            {positive ? <ArrowUpRight size={12} aria-hidden="true" /> : <ArrowDownRight size={12} aria-hidden="true" />}
            {delta}
          </span>
        )}
      </div>
      <p className="stat-label">{label}</p>
      <p className="stat-value mono">{value}</p>
      <MeterBar level={level} />
    </Comp>
  );
}

function StatusIcon({ status }) {
  switch (status) {
    case "تحویل شده": return <CheckCircle2 size={13} />;
    case "در حال ارسال": return <Truck size={13} />;
    case "در انتظار پردازش": return <Clock size={13} />;
    case "لغو شده": case "مرجوع شده": return <XCircle size={13} />;
    default: return null;
  }
}

export function Badge({ status }) {
  return (
    <span className={statusClass(status)}>
      <StatusIcon status={status} />
      {status}
    </span>
  );
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="بستن پنجره">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  );
}

export function FullScreenState({ kind, message, onRetry }) {
  return (
    <div className="full-screen-state">
      {kind === "loading" ? (
        <>
          <div className="spinner" role="status" aria-label="در حال بارگذاری" />
          <p className="bold">در حال بارگذاری اطلاعات پنل...</p>
        </>
      ) : (
        <>
          <AlertTriangle size={30} />
          <p className="bold">خطا در دریافت اطلاعات از سرور</p>
          <p>{message}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="btn btn-primary">
              <RefreshCw size={15} aria-hidden="true" /> تلاش مجدد
            </button>
          )}
        </>
      )}
    </div>
  );
}
