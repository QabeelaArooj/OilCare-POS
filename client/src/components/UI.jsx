import { DATE_FILTER_OPTIONS } from "../utils/finance";

export function Stat({ label, value, icon, tone = "blue", foot, onClick }) {
  return (
    <div
      className={`stat-card ${onClick ? "clickable-card" : ""}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") onClick(); } : undefined}
    >
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}

export function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  disabled = false,
  min
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        min={min}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function SelectField({ label, value, onChange, options, allowEmpty = true, disabled = false }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {allowEmpty && (
          <option value="">Select {label.replace(" *", "")}</option>
        )}
        {options.map((o) => {
          const val = typeof o === "object" ? o.value : o;
          const text = typeof o === "object" ? o.label : o;
          return (
            <option key={val} value={val}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}

export function Search({ value, setValue, placeholder = "Search records..." }) {
  return (
    <input
      className="search"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      placeholder={placeholder}
    />
  );
}

export function Status({ value }) {
  const v = String(value || "");
  const c =
    v === "Paid" ||
    v === "Approved" ||
    v === "Active" ||
    v === "In Stock" ||
    v === "Clear" ||
    v === "Delivered"
      ? "good"
      : v === "Rejected" ||
          v === "Out of Stock" ||
          v === "Inactive" ||
          v === "Overdue" ||
          v === "Unpaid"
        ? "bad"
        : "wait";
  return <span className={`status ${c}`}>{v}</span>;
}

export function CommonTable({ headers, rows, renderRow, emptyText = "No records found." }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map(renderRow)
          ) : (
            <tr>
              <td colSpan={headers.length} className="empty">
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function ToggleSwitch({ checked, onChange, label, description }) {
  return (
    <label className="toggle-row">
      <div className="toggle-copy">
        <b>{label}</b>
        {description && <small>{description}</small>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        className={`toggle-btn ${checked ? "on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-knob" />
      </button>
    </label>
  );
}

export function DateFilterBar({
  filter,
  setFilter,
  customFrom,
  setCustomFrom,
  customTo,
  setCustomTo,
  options = DATE_FILTER_OPTIONS
}) {
  return (
    <div className="date-filter-bar">
      <select
        className="filter-select"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        aria-label="Date range filter"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      {filter === "Custom Date Range" && (
        <div className="custom-date-inputs">
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            aria-label="From date"
          />
          <span>to</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            aria-label="To date"
          />
        </div>
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, wide = false, children }) {
  if (!open) return null;
  return (
    <div className="account-modal-backdrop" onClick={onClose}>
      <section
        className={`account-modal ${wide ? "wide-modal" : ""}`}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          aria-label="Close modal"
          onClick={onClose}
        >
          ×
        </button>
        {title && <h2 className="modal-title">{title}</h2>}
        {subtitle && <p className="profile-modal-subtitle">{subtitle}</p>}
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}
