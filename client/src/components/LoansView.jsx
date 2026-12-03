import { useMemo, useState } from "react";
import { dateOf, money, number } from "../utils/finance";
import { CommonTable, Field, Modal, Search, SelectField, Stat, Status } from "./UI";

export function LoansView({
  loans,
  setLoans,
  loanInstallments,
  setLoanInstallments,
  settings,
  activeUser,
  canDelete,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";

  const [form, setForm] = useState({
    lender: "",
    amount: "",
    date: today,
    loanType: "Business Loan",
    method: "Cash",
    installments: "6",
    firstDueDate: today,
    description: ""
  });

  const [search, setSearch] = useState("");
  const [selectedLoanId, setSelectedLoanId] = useState("");
  const [repayModalInst, setRepayModalInst] = useState(null);
  const [repayForm, setRepayForm] = useState({
    amount: "",
    interestAmount: "0",
    method: "Cash",
    paidDate: today,
    notes: ""
  });

  const createLoan = () => {
    const lender = form.lender.trim();
    const amount = number(form.amount);
    const totalInst = Math.max(1, Math.round(number(form.installments) || 1));

    if (!lender || amount <= 0) {
      return flash("Lender name and positive loan amount are required.");
    }

    const loanId = makeId("LOAN");
    const loanRecord = {
      id: loanId,
      client_id: loanId,
      lender,
      lender_name: lender,
      amount,
      loan_amount: amount,
      date: form.date || today,
      received_date: form.date || today,
      loanType: form.loanType || "Business Loan",
      loan_type: form.loanType || "Business Loan",
      method: form.method || "Cash",
      payment_method: form.method || "Cash",
      description: form.description.trim(),
      totalInstallments: totalInst,
      total_installments: totalInst,
      remainingAmount: amount,
      remaining_amount: amount,
      status: "Active",
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin"
    };

    // Build installment schedule evenly
    const baseAmount = Math.floor((amount / totalInst) * 100) / 100;
    const remainder = Math.round((amount - baseAmount * totalInst) * 100) / 100;
    const firstDue = new Date(`${form.firstDueDate || today}T00:00:00`);

    const schedule = Array.from({ length: totalInst }).map((_, idx) => {
      const due = new Date(firstDue);
      due.setMonth(due.getMonth() + idx);
      const dueDateStr = [
        due.getFullYear(),
        String(due.getMonth() + 1).padStart(2, "0"),
        String(due.getDate()).padStart(2, "0")
      ].join("-");
      const instAmt = idx === totalInst - 1 ? Math.round((baseAmount + remainder) * 100) / 100 : baseAmount;
      const instId = `${loanId}:inst:${idx + 1}`;
      return {
        id: instId,
        client_id: instId,
        loanId,
        loan_client_id: loanId,
        installmentNumber: idx + 1,
        installment_number: idx + 1,
        amount: instAmt,
        paidAmount: 0,
        paid_amount: 0,
        dueDate: dueDateStr,
        due_date: dueDateStr,
        paidDate: "",
        paid_date: "",
        status: "Pending",
        method: form.method || "Cash",
        interestAmount: 0,
        notes: ""
      };
    });

    setLoans((old) => [loanRecord, ...old]);
    setLoanInstallments((old) => [...old, ...schedule]);
    setSelectedLoanId(loanId);

    onLogActivity?.({
      activityType: "Loan Entry",
      recordType: "loan",
      recordId: loanId,
      recordNumber: loanId,
      amount,
      description: `Loan received from ${lender} (${totalInst} installments)`
    });

    setForm({
      lender: "",
      amount: "",
      date: today,
      loanType: "Business Loan",
      method: "Cash",
      installments: "6",
      firstDueDate: today,
      description: ""
    });
    flash(`Loan ${loanId} recorded. Cash/Bank and Liabilities updated.`);
  };

  const getComputedInstStatus = (inst) => {
    const amt = number(inst.amount);
    const paid = number(inst.paidAmount ?? inst.paid_amount);
    if (paid >= amt && amt > 0) return "Paid";
    if (paid > 0 && paid < amt) return "Partially Paid";
    if (inst.dueDate && inst.dueDate < today) return "Overdue";
    return "Pending";
  };

  const openRepayModal = (inst) => {
    const remaining = Math.max(0, number(inst.amount) - number(inst.paidAmount ?? inst.paid_amount));
    setRepayModalInst(inst);
    setRepayForm({
      amount: String(remaining),
      interestAmount: "0",
      method: "Cash",
      paidDate: today,
      notes: ""
    });
  };

  const submitRepayment = (e) => {
    e.preventDefault();
    if (!repayModalInst) return;
    const payAmt = number(repayForm.amount);
    const interestAmt = Math.max(0, number(repayForm.interestAmount));
    const currentPaid = number(repayModalInst.paidAmount ?? repayModalInst.paid_amount);
    const instRemaining = Math.max(0, number(repayModalInst.amount) - currentPaid);

    if (payAmt <= 0 || payAmt > instRemaining + 0.01) {
      return flash(`Repayment principal must be between 1 and ${money(instRemaining, cur)}.`);
    }

    const newPaid = Math.min(number(repayModalInst.amount), currentPaid + payAmt);
    const newStatus = newPaid >= number(repayModalInst.amount) ? "Paid" : "Partially Paid";

    const updatedInstallments = loanInstallments.map((inst) =>
      inst.id === repayModalInst.id
        ? {
            ...inst,
            paidAmount: newPaid,
            paid_amount: newPaid,
            paidDate: repayForm.paidDate || today,
            paid_date: repayForm.paidDate || today,
            status: newStatus,
            method: repayForm.method || "Cash",
            payment_method: repayForm.method || "Cash",
            interestAmount: number(inst.interestAmount) + interestAmt,
            interest_amount: number(inst.interestAmount) + interestAmt,
            notes: repayForm.notes.trim() || inst.notes
          }
        : inst
    );

    setLoanInstallments(updatedInstallments);

    // Recalculate remaining amount on the parent loan
    const loanInsts = updatedInstallments.filter(
      (x) => String(x.loanId || x.loan_client_id) === String(repayModalInst.loanId || repayModalInst.loan_client_id)
    );
    const totalPaidForLoan = loanInsts.reduce((s, x) => s + number(x.paidAmount ?? x.paid_amount), 0);

    setLoans((old) =>
      old.map((l) => {
        if (String(l.id) !== String(repayModalInst.loanId || repayModalInst.loan_client_id)) return l;
        const orig = number(l.amount ?? l.loan_amount);
        const rem = Math.max(0, orig - totalPaidForLoan);
        return {
          ...l,
          remainingAmount: rem,
          remaining_amount: rem,
          status: rem <= 0 ? "Paid" : "Active"
        };
      })
    );

    onLogActivity?.({
      activityType: "Loan Repayment",
      recordType: "loan",
      recordId: repayModalInst.loanId,
      recordNumber: `Inst #${repayModalInst.installmentNumber}`,
      amount: payAmt + interestAmt,
      description: `Paid installment #${repayModalInst.installmentNumber}${interestAmt > 0 ? ` (incl. interest ${money(interestAmt, cur)})` : ""}`
    });

    setRepayModalInst(null);
    flash("Loan installment payment recorded.");
  };

  const totalLoanAmount = loans.reduce((s, l) => s + number(l.amount ?? l.loan_amount), 0);
  const totalRemaining = loans.reduce((s, l) => s + number(l.remainingAmount ?? l.remaining_amount), 0);
  const totalRepaid = Math.max(0, totalLoanAmount - totalRemaining);
  const upcomingCount = loanInstallments.filter(
    (i) => getComputedInstStatus(i) !== "Paid"
  ).length;

  const q = search.trim().toLowerCase();
  const filteredLoans = loans.filter((l) =>
    [l.lender, l.loanType, l.description, l.status]
      .some((f) => String(f || "").toLowerCase().includes(q))
  );

  const activeLoan = loans.find((l) => String(l.id) === String(selectedLoanId)) || filteredLoans[0] || null;
  const activeInstallments = useMemo(() => {
    if (!activeLoan) return [];
    return loanInstallments
      .filter((i) => String(i.loanId || i.loan_client_id) === String(activeLoan.id))
      .sort((a, b) => number(a.installmentNumber) - number(b.installmentNumber));
  }, [loanInstallments, activeLoan]);

  const upcomingAlerts = loanInstallments
    .filter((i) => getComputedInstStatus(i) !== "Paid")
    .sort((a, b) => String(a.dueDate || "").localeCompare(String(b.dueDate || "")))
    .slice(0, 8);

  return (
    <>
      <div className="stats">
        <Stat label="Total Borrowed" value={money(totalLoanAmount, cur)} icon="⚖" tone="purple" foot={`${loans.length} loan account(s)`} />
        <Stat label="Total Repaid" value={money(totalRepaid, cur)} icon="✓" tone="green" foot="Principal repaid" />
        <Stat label="Outstanding Liability" value={money(totalRemaining, cur)} icon="◷" tone="orange" foot="Remaining loan balance" />
        <Stat label="Open Installments" value={upcomingCount} icon="!" tone="blue" foot="Pending / Overdue installments" />
      </div>

      <div className="form-panel">
        <div className="panel-head">
          <div>
            <h3>Receive New Loan</h3>
            <p>Receiving a loan increases Cash/Bank balance and Liabilities. Never counted as Sales or Profit.</p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="Lender Name *" value={form.lender} onChange={(v) => setForm({ ...form, lender: v })} placeholder="Person / Bank / Institution" />
          <Field label="Loan Amount *" type="number" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
          <Field label="Loan Received Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <SelectField
            label="Loan Type"
            value={form.loanType}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, loanType: v })}
            options={["Business Loan", "Bank Loan", "Personal / Partner Loan", "Equipment Finance", "Other"]}
          />
          <SelectField
            label="Payment Method"
            value={form.method}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, method: v })}
            options={["Cash", "Bank Transfer", "Card", "Other"]}
          />
          <Field label="Total Installments *" type="number" value={form.installments} onChange={(v) => setForm({ ...form, installments: v })} />
          <Field label="First Installment Due Date" type="date" value={form.firstDueDate} onChange={(v) => setForm({ ...form, firstDueDate: v })} />
          <Field label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} placeholder="Terms or notes" />
        </div>
        <button type="button" className="btn primary" onClick={createLoan}>
          Record Loan & Generate Installments
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Loans List ({filteredLoans.length})</h3>
            <p>Click "Manage Installments" on any loan to view or pay its installment schedule</p>
          </div>
          <Search value={search} setValue={setSearch} placeholder="Search lender or type..." />
        </div>
        <CommonTable
          headers={["Lender", "Type", "Received Date", "Loan Amount", "Remaining", "Installments", "Status", "Actions"]}
          rows={filteredLoans}
          renderRow={(l) => {
            const insts = loanInstallments.filter((i) => String(i.loanId || i.loan_client_id) === String(l.id));
            const paidCount = insts.filter((i) => getComputedInstStatus(i) === "Paid").length;
            return (
              <tr key={l.id} className={activeLoan?.id === l.id ? "selected-row" : ""}>
                <td className="strong">{l.lender || l.lender_name}</td>
                <td>{l.loanType || l.loan_type}</td>
                <td>{dateOf(l.date || l.received_date)}</td>
                <td>{money(l.amount ?? l.loan_amount, cur)}</td>
                <td className="strong">{money(l.remainingAmount ?? l.remaining_amount, cur)}</td>
                <td>{paidCount} / {insts.length || l.totalInstallments} Paid</td>
                <td><Status value={l.status || "Active"} /></td>
                <td className="actions">
                  <button
                    type="button"
                    className="btn light small"
                    onClick={() => setSelectedLoanId(l.id)}
                  >
                    Manage Installments
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn danger small"
                      onClick={() => {
                        setLoans((old) => old.filter((x) => x.id !== l.id));
                        setLoanInstallments((old) => old.filter((i) => String(i.loanId) !== String(l.id)));
                        flash("Loan removed.");
                      }}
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

      {activeLoan && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Installment Schedule — {activeLoan.lender || activeLoan.lender_name}</h3>
              <p>
                Total: {money(activeLoan.amount ?? activeLoan.loan_amount, cur)} · Remaining: {money(activeLoan.remainingAmount ?? activeLoan.remaining_amount, cur)}
              </p>
            </div>
            <span className="pill">{activeInstallments.length} Installments</span>
          </div>
          <CommonTable
            headers={["#", "Due Date", "Installment Amount", "Paid Amount", "Paid Date", "Interest", "Status", "Action"]}
            rows={activeInstallments}
            renderRow={(inst) => {
              const st = getComputedInstStatus(inst);
              const paid = number(inst.paidAmount ?? inst.paid_amount);
              return (
                <tr key={inst.id}>
                  <td className="strong">#{inst.installmentNumber}</td>
                  <td>{dateOf(inst.dueDate || inst.due_date)}</td>
                  <td>{money(inst.amount, cur)}</td>
                  <td>{money(paid, cur)}</td>
                  <td>{inst.paidDate ? dateOf(inst.paidDate) : "-"}</td>
                  <td>{number(inst.interestAmount) > 0 ? money(inst.interestAmount, cur) : "-"}</td>
                  <td><Status value={st} /></td>
                  <td>
                    {st !== "Paid" ? (
                      <button type="button" className="btn primary small" onClick={() => openRepayModal(inst)}>
                        Pay Installment
                      </button>
                    ) : (
                      <span className="muted">Settled</span>
                    )}
                  </td>
                </tr>
              );
            }}
          />
        </section>
      )}

      {upcomingAlerts.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Upcoming & Overdue Installments</h3>
              <p>Next scheduled repayments across all active loans</p>
            </div>
          </div>
          <CommonTable
            headers={["Lender", "Installment", "Due Date", "Due Amount", "Status", "Action"]}
            rows={upcomingAlerts}
            renderRow={(inst) => {
              const parent = loans.find((l) => String(l.id) === String(inst.loanId || inst.loan_client_id));
              const st = getComputedInstStatus(inst);
              const rem = Math.max(0, number(inst.amount) - number(inst.paidAmount ?? inst.paid_amount));
              return (
                <tr key={inst.id}>
                  <td className="strong">{parent?.lender || "Loan"}</td>
                  <td>#{inst.installmentNumber}</td>
                  <td>{dateOf(inst.dueDate)}</td>
                  <td>{money(rem, cur)}</td>
                  <td><Status value={st} /></td>
                  <td>
                    <button type="button" className="btn light small" onClick={() => openRepayModal(inst)}>
                      Record Payment
                    </button>
                  </td>
                </tr>
              );
            }}
          />
        </section>
      )}

      <Modal
        open={Boolean(repayModalInst)}
        onClose={() => setRepayModalInst(null)}
        title={`Pay Installment #${repayModalInst?.installmentNumber || ""}`}
        subtitle="Principal repayment reduces Liabilities & Cash/Bank. Any interest is recorded separately as an Expense."
      >
        <form onSubmit={submitRepayment}>
          <div className="form-grid">
            <Field
              label="Principal Repayment Amount *"
              type="number"
              value={repayForm.amount}
              onChange={(v) => setRepayForm({ ...repayForm, amount: v })}
            />
            <Field
              label="Interest Paid (Optional Expense)"
              type="number"
              value={repayForm.interestAmount}
              onChange={(v) => setRepayForm({ ...repayForm, interestAmount: v })}
            />
            <SelectField
              label="Payment Method"
              value={repayForm.method}
              allowEmpty={false}
              onChange={(v) => setRepayForm({ ...repayForm, method: v })}
              options={["Cash", "Bank Transfer", "Card", "Other"]}
            />
            <Field
              label="Paid Date"
              type="date"
              value={repayForm.paidDate}
              onChange={(v) => setRepayForm({ ...repayForm, paidDate: v })}
            />
            <Field
              label="Notes"
              value={repayForm.notes}
              onChange={(v) => setRepayForm({ ...repayForm, notes: v })}
            />
          </div>
          <button type="submit" className="btn primary full">
            Confirm Installment Payment
          </button>
        </form>
      </Modal>
    </>
  );
}
