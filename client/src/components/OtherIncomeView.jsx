import { useState } from "react";
import {
  dateOf,
  isDateInRange,
  money,
  number,
  OPERATING_INCOME_TYPES
} from "../utils/finance";
import { API_BASE, getAuthHeaders } from "../utils/invoiceShare";
import { CommonTable, DateFilterBar, Field, Modal, Search, SelectField, Stat } from "./UI";

const INCOME_TYPES = [
  "Used Oil Sale",
  "Scrap Sale",
  "Other Income",
  "Investment Received",
  "Loan Received"
];

export function OtherIncomeView({
  otherIncome,
  setOtherIncome,
  settings,
  activeUser,
  canDelete,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [editingId, setEditingId] = useState(null);
  const [viewItem, setViewItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [form, setForm] = useState({
    incomeType: "Used Oil Sale",
    amount: "",
    date: today,
    description: "",
    method: "Cash",
    reference: ""
  });

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("All Time");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const resetForm = () => {
    setEditingId(null);
    setForm({
      incomeType: "Used Oil Sale",
      amount: "",
      date: today,
      description: "",
      method: "Cash",
      reference: ""
    });
  };

  const saveEntry = () => {
    const amt = number(form.amount);
    if (!form.incomeType || amt <= 0) {
      return flash("Select income type and enter a valid positive amount.");
    }

    const payload = {
      incomeType: form.incomeType,
      income_type: form.incomeType,
      amount: amt,
      date: form.date || today,
      income_date: form.date || today,
      description: form.description.trim(),
      method: form.method || "Cash",
      payment_method: form.method || "Cash",
      reference: form.reference.trim(),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin"
    };

    if (editingId) {
      setOtherIncome((old) =>
        old.map((row) => (row.id === editingId ? { ...row, ...payload } : row))
      );
      resetForm();
      flash("Other income entry updated.");
      return;
    }

    const id = makeId("INC");
    setOtherIncome((old) => [{ id, client_id: id, ...payload }, ...old]);
    onLogActivity?.({
      activityType: "Other Income",
      recordType: "otherIncome",
      recordId: id,
      recordNumber: form.reference || id,
      amount: amt,
      description: `${form.incomeType}: ${form.description || "Recorded"}`
    });
    resetForm();
    flash(`${form.incomeType} recorded successfully.`);
  };

  const q = search.trim().toLowerCase();
  const filteredRows = otherIncome.filter((row) => {
    const t = row.incomeType || row.income_type || "Other Income";
    if (typeFilter !== "All" && t !== typeFilter) return false;
    if (!isDateInRange(row.date || row.income_date, dateFilter, customFrom, customTo)) return false;
    if (!q) return true;
    return [t, row.description, row.reference, row.method, row.createdByName]
      .some((f) => String(f || "").toLowerCase().includes(q));
  });

  const operatingTotal = filteredRows
    .filter((r) => OPERATING_INCOME_TYPES.includes(r.incomeType || r.income_type))
    .reduce((s, r) => s + number(r.amount), 0);
  const investmentTotal = filteredRows
    .filter((r) => (r.incomeType || r.income_type) === "Investment Received")
    .reduce((s, r) => s + number(r.amount), 0);
  const loanTotal = filteredRows
    .filter((r) => (r.incomeType || r.income_type) === "Loan Received")
    .reduce((s, r) => s + number(r.amount), 0);

  return (
    <>
      <div className="stats" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <Stat
          label="Operating Other Income"
          value={money(operatingTotal, cur)}
          icon="₨"
          tone="green"
          foot="Used Oil, Scrap & Other (separate from Sales)"
        />
        <Stat
          label="Investment Received"
          value={money(investmentTotal, cur)}
          icon="◈"
          tone="blue"
          foot="Owner equity — excluded from Business Profit"
        />
        <Stat
          label="Loans Recorded Here"
          value={money(loanTotal, cur)}
          icon="⚖"
          tone="orange"
          foot="Liability — excluded from Sales & Profit"
        />
      </div>

      <div className="form-panel">
        <div className="panel-head">
          <div>
            <h3>{editingId ? "Edit Other Income Entry" : "Record Other Income / Capital / Loan"}</h3>
            <p>Used Oil Sale & Scrap Sale are tracked separately from regular sales. Loans & Investments update Cash/Bank without inflating profit.</p>
          </div>
          {editingId && (
            <button type="button" className="btn outline small" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>

        <div className="form-grid">
          <SelectField
            label="Income Type *"
            value={form.incomeType}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, incomeType: v })}
            options={INCOME_TYPES}
          />
          <Field
            label="Amount *"
            type="number"
            value={form.amount}
            onChange={(v) => setForm({ ...form, amount: v })}
          />
          <Field
            label="Date"
            type="date"
            value={form.date}
            onChange={(v) => setForm({ ...form, date: v })}
          />
          <SelectField
            label="Payment Method"
            value={form.method}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, method: v })}
            options={["Cash", "Bank Transfer", "Card", "JazzCash / Easypaisa", "Other"]}
          />
          <Field
            label="Reference Number (Optional)"
            value={form.reference}
            onChange={(v) => setForm({ ...form, reference: v })}
          />
          <Field
            label="Description"
            value={form.description}
            onChange={(v) => setForm({ ...form, description: v })}
            placeholder="Details about this receipt"
          />
        </div>
        <button type="button" className="btn primary" onClick={saveEntry}>
          {editingId ? "Update Entry" : "Save Income Entry"}
        </button>
      </div>

      <section className="panel">
        <div className="panel-head" style={{ flexWrap: "wrap" }}>
          <div>
            <h3>Other Income History ({filteredRows.length})</h3>
          </div>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            <select
              className="filter-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="All">All Types</option>
              {INCOME_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <DateFilterBar
              filter={dateFilter}
              setFilter={setDateFilter}
              customFrom={customFrom}
              setCustomFrom={setCustomFrom}
              customTo={customTo}
              setCustomTo={setCustomTo}
            />
            <Search value={search} setValue={setSearch} />
          </div>
        </div>

        <CommonTable
          headers={["Date", "Type", "Description", "Method", "Reference", "Created By", "Amount", "Actions"]}
          rows={filteredRows}
          renderRow={(row) => {
            const t = row.incomeType || row.income_type;
            return (
              <tr key={row.id}>
                <td>{dateOf(row.date || row.income_date)}</td>
                <td><span className="pill">{t}</span></td>
                <td>{row.description || "-"}</td>
                <td>{row.method || row.payment_method || "Cash"}</td>
                <td>{row.reference || "-"}</td>
                <td>{row.createdByName || "Admin"}</td>
                <td className="strong">{money(row.amount, cur)}</td>
                <td className="actions">
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => setViewItem(row)}
                  >
                    View
                  </button>
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => {
                      setEditingId(row.id);
                      setForm({
                        incomeType: t,
                        amount: row.amount,
                        date: dateOf(row.date || row.income_date) || today,
                        description: row.description || "",
                        method: row.method || "Cash",
                        reference: row.reference || ""
                      });
                    }}
                  >
                    Edit
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn danger small"
                      onClick={() => setDeleteItem(row)}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            );
          }}
        />
      </section>

      <Modal open={Boolean(viewItem)} onClose={() => setViewItem(null)} title={viewItem?.incomeType || "Other Income"}>
        {viewItem && (
          <div className="report-list">
            <div><span>Date</span><b>{dateOf(viewItem.date || viewItem.income_date)}</b></div>
            <div><span>Type</span><b>{viewItem.incomeType || viewItem.income_type}</b></div>
            <div><span>Method</span><b>{viewItem.method || "Cash"}</b></div>
            <div><span>Reference</span><b>{viewItem.reference || "-"}</b></div>
            <div><span>Amount</span><b>{money(viewItem.amount, cur)}</b></div>
            <div><span>Description</span><b>{viewItem.description || "-"}</b></div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteItem)}
        onClose={() => setDeleteItem(null)}
        title="Delete Other Income Entry?"
        subtitle={`Are you sure you want to delete ${deleteItem?.incomeType} (${money(deleteItem?.amount, cur)})?`}
      >
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn outline" onClick={() => setDeleteItem(null)}>Cancel</button>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              const target = deleteItem;
              setOtherIncome((old) => old.filter((x) => x.id !== target.id));
              if (navigator.onLine) {
                fetch(`${API_BASE}/api/other-income/${encodeURIComponent(target.client_id || target.id)}`, {
                  method: "DELETE",
                  headers: getAuthHeaders()
                }).catch(() => {});
              }
              setDeleteItem(null);
              flash("Entry removed.");
            }}
          >
            Confirm Delete
          </button>
        </div>
      </Modal>
    </>
  );
}
