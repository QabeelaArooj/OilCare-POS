import { useState } from "react";
import { computeFinancialSnapshot, dateOf, money, number, paymentStatus } from "../utils/finance";
import { CommonTable, Field, Search, SelectField, Stat, Status } from "./UI";

export function PurchasesView({
  products,
  setProducts,
  suppliers,
  purchases,
  setPurchases,
  supplierPayments,
  setSupplierPayments,
  settings,
  activeUser,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    supplier: "",
    product: "",
    reference: "",
    qty: "",
    cost: "",
    paid: "0",
    paymentMethod: "Cash",
    date: today
  });

  // Supplier settlement form
  const [settleId, setSettleId] = useState("");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMethod, setSettleMethod] = useState("Cash");
  const [settleDate, setSettleDate] = useState(today);
  const [settleRef, setSettleRef] = useState("");
  const [settleNotes, setSettleNotes] = useState("");

  const savePurchase = () => {
    const qty = number(form.qty);
    const cost = number(form.cost);
    const paid = number(form.paid);
    const total = qty * cost;

    if (!form.product?.trim()) return flash("Please select a product.");
    const selectedProduct = products.find(
      (p) => p.name?.toLowerCase() === form.product.toLowerCase()
    );
    if (!selectedProduct) return flash("Selected product does not exist.");
    if (qty <= 0 || cost <= 0 || paid < 0) return flash("Enter valid quantity, cost, and paid amount.");
    if (paid > total) return flash("Initial paid amount cannot exceed purchase total.");

    const id = makeId("purchase");
    const purchase = {
      id,
      client_id: id,
      product_id: selectedProduct.id,
      product_client_id: selectedProduct.client_id || String(selectedProduct.id),
      supplier: form.supplier || "-",
      product: selectedProduct.name,
      reference: form.reference || "-",
      qty,
      cost,
      total_amount: total,
      date: form.date || today,
      purchase_date: form.date || today,
      paid,
      paid_amount: paid,
      initial_paid: paid,
      initial_paid_amount: paid,
      payment_method: form.paymentMethod || "Cash",
      payment_status: paymentStatus(paid, total),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin"
    };

    setPurchases((old) => [purchase, ...old]);
    setProducts((old) =>
      old.map((p) =>
        p.id === selectedProduct.id
          ? { ...p, qty: number(p.qty) + qty, buy: cost }
          : p
      )
    );

    onLogActivity?.({
      activityType: "New Purchase",
      recordType: "purchase",
      recordId: id,
      recordNumber: form.reference || id,
      amount: total,
      description: `Purchased ${qty} × ${selectedProduct.name}`
    });

    setForm({
      supplier: "",
      product: "",
      reference: "",
      qty: "",
      cost: "",
      paid: "0",
      paymentMethod: "Cash",
      date: today
    });
    flash("Purchase recorded and stock increased.");
  };

  const selectedPurchase = purchases.find((p) => String(p.id) === String(settleId));
  const selTotal = selectedPurchase
    ? number(selectedPurchase.total_amount) || number(selectedPurchase.qty) * number(selectedPurchase.cost)
    : 0;
  const selOutstanding = selectedPurchase ? Math.max(0, selTotal - number(selectedPurchase.paid)) : 0;

  const recordSupplierPayment = () => {
    const value = number(settleAmount);
    if (!selectedPurchase || value <= 0) return flash("Select a purchase and enter a valid payment amount.");
    if (value > selOutstanding) return flash("Payment cannot exceed supplier outstanding balance.");

    const id = makeId("supplier-payment");
    const newPaid = number(selectedPurchase.paid || 0) + value;
    const payment = {
      id,
      client_id: id,
      purchase: selectedPurchase.id,
      purchase_id: selectedPurchase.id,
      supplier: selectedPurchase.supplier || "-",
      amount: value,
      method: settleMethod,
      payment_method: settleMethod,
      date: settleDate,
      payment_date: settleDate,
      reference_number: settleRef,
      notes: settleNotes
    };

    setSupplierPayments((old) => [payment, ...old]);
    setPurchases((old) =>
      old.map((p) =>
        p.id === selectedPurchase.id
          ? {
              ...p,
              paid: newPaid,
              paid_amount: newPaid,
              initial_paid:
                p.initial_paid !== undefined
                  ? p.initial_paid
                  : p.initial_paid_amount !== undefined
                    ? p.initial_paid_amount
                    : Math.max(
                        0,
                        number(p.paid) -
                          supplierPayments
                            .filter((sp) => String(sp.purchase || sp.purchase_id) === String(p.id))
                            .reduce((sum, sp) => sum + number(sp.amount), 0)
                      ),
              payment_status: paymentStatus(newPaid, selTotal)
            }
          : p
      )
    );
    setSettleId("");
    setSettleAmount("");
    setSettleRef("");
    setSettleNotes("");
    flash("Supplier payment recorded successfully.");
  };

  const q = search.trim().toLowerCase();
  const rows = purchases.filter((p) =>
    [p.supplier, p.product, p.reference].some((f) => String(f || "").toLowerCase().includes(q))
  );

  return (
    <>
      <div className="form-panel">
        <h3>Record Purchase / Stock In</h3>
        <div className="form-grid">
          <SelectField
            label="Supplier"
            value={form.supplier}
            onChange={(v) => setForm({ ...form, supplier: v })}
            options={suppliers.map((s) => s.name)}
          />
          <SelectField
            label="Select Product *"
            value={form.product}
            onChange={(v) => setForm({ ...form, product: v })}
            options={products.map((p) => p.name)}
          />
          <Field label="Invoice / Reference" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
          <Field label="Quantity" type="number" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} />
          <Field label="Unit Cost" type="number" value={form.cost} onChange={(v) => setForm({ ...form, cost: v })} />
          <Field label="Initial Paid Amount" type="number" value={form.paid} onChange={(v) => setForm({ ...form, paid: v })} />
          <SelectField
            label="Payment Method"
            value={form.paymentMethod}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, paymentMethod: v })}
            options={["Cash", "Bank Transfer", "Card", "Other"]}
          />
          <Field label="Purchase Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
        </div>
        <button type="button" className="btn primary" onClick={savePurchase}>
          Save Purchase
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Purchase History ({rows.length})</h3>
          <Search value={search} setValue={setSearch} />
        </div>
        <CommonTable
          headers={["Date", "Supplier", "Product", "Reference", "Qty", "Unit Cost", "Total", "Paid", "Balance", "Status"]}
          rows={rows}
          renderRow={(p) => {
            const total = number(p.total_amount) || number(p.qty) * number(p.cost);
            const balance = Math.max(0, total - number(p.paid));
            return (
              <tr key={p.id}>
                <td>{dateOf(p.date)}</td>
                <td>{p.supplier}</td>
                <td className="strong">{p.product}</td>
                <td>{p.reference}</td>
                <td>{p.qty}</td>
                <td>{money(p.cost, cur)}</td>
                <td>{money(total, cur)}</td>
                <td>{money(p.paid, cur)}</td>
                <td>{money(balance, cur)}</td>
                <td><Status value={paymentStatus(p.paid, total)} /></td>
              </tr>
            );
          }}
        />
      </section>

      <div className="form-panel">
        <h3>Pay Supplier / Settle Purchase</h3>
        <div className="form-grid">
          <label className="field">
            <span>Select Purchase *</span>
            <select value={settleId} onChange={(e) => setSettleId(e.target.value)}>
              <option value="">Select Purchase</option>
              {purchases
                .filter((p) => {
                  const total = number(p.total_amount) || number(p.qty) * number(p.cost);
                  return number(p.paid) < total;
                })
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.supplier} · {p.product} · {p.id}
                  </option>
                ))}
            </select>
          </label>
          <Field label="Purchase Total" value={money(selTotal, cur)} onChange={() => {}} disabled />
          <Field label="Outstanding Balance" value={money(selOutstanding, cur)} onChange={() => {}} disabled />
          <Field label="Payment Amount *" type="number" value={settleAmount} onChange={setSettleAmount} />
          <SelectField label="Method" value={settleMethod} allowEmpty={false} onChange={setSettleMethod} options={["Cash", "Bank Transfer", "Card", "Other"]} />
          <Field label="Payment Date" type="date" value={settleDate} onChange={setSettleDate} />
          <Field label="Reference Number" value={settleRef} onChange={setSettleRef} />
          <Field label="Notes" value={settleNotes} onChange={setSettleNotes} />
        </div>
        <button type="button" className="btn primary" onClick={recordSupplierPayment}>
          Record Supplier Payment
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Supplier Payment History</h3>
        </div>
        <CommonTable
          headers={["Date", "Supplier", "Purchase", "Method", "Amount", "Reference"]}
          rows={supplierPayments}
          renderRow={(p) => (
            <tr key={p.id}>
              <td>{dateOf(p.date || p.payment_date)}</td>
              <td>{p.supplier || "-"}</td>
              <td>{p.purchase || p.purchase_id || "-"}</td>
              <td>{p.method || p.payment_method || "Cash"}</td>
              <td>{money(p.amount, cur)}</td>
              <td>{p.reference_number || "-"}</td>
            </tr>
          )}
        />
      </section>
    </>
  );
}

export function SuppliersView({ suppliers, setSuppliers, purchases, settings, canDelete, makeId, flash }) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", company: "", address: "" });

  const supplierBalance = (supplierName) =>
    purchases
      .filter((p) => p.supplier === supplierName)
      .reduce((sum, p) => {
        const total = number(p.total_amount) || number(p.qty) * number(p.cost);
        return sum + Math.max(0, total - number(p.paid));
      }, 0);

  const addSupplier = () => {
    if (!form.name.trim()) return flash("Supplier name is required.");
    const id = makeId("sup");
    setSuppliers((old) => [
      {
        id,
        client_id: id,
        name: form.name.trim(),
        phone: form.phone.trim(),
        company: form.company.trim(),
        address: form.address.trim()
      },
      ...old
    ]);
    setForm({ name: "", phone: "", company: "", address: "" });
    flash("Supplier added.");
  };

  const q = search.trim().toLowerCase();
  const rows = suppliers.filter((s) =>
    [s.name, s.phone, s.company].some((f) => String(f || "").toLowerCase().includes(q))
  );

  return (
    <>
      <div className="form-panel">
        <h3>Add Supplier</h3>
        <div className="form-grid">
          <Field label="Supplier Name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
          <Field label="Company" value={form.company} onChange={(v) => setForm({ ...form, company: v })} />
          <Field label="Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
        </div>
        <button type="button" className="btn primary" onClick={addSupplier}>
          Add Supplier
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Suppliers ({rows.length})</h3>
          <Search value={search} setValue={setSearch} />
        </div>
        <CommonTable
          headers={["Name", "Phone", "Company", "Address", "Outstanding Payable", "Action"]}
          rows={rows}
          renderRow={(s) => (
            <tr key={s.id}>
              <td className="strong">{s.name}</td>
              <td>{s.phone || "-"}</td>
              <td>{s.company || "-"}</td>
              <td>{s.address || "-"}</td>
              <td className="strong">{money(supplierBalance(s.name), cur)}</td>
              <td>
                {canDelete && (
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={() => {
                      setSuppliers((old) => old.filter((x) => x.id !== s.id));
                      flash("Supplier removed.");
                    }}
                  >
                    Delete
                  </button>
                )}
              </td>
            </tr>
          )}
        />
      </section>
    </>
  );
}

export function ExpensesView({
  expenses,
  setExpenses,
  settings,
  activeUser,
  canDelete,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    title: "",
    category: "Rent",
    amount: "",
    method: "Cash",
    date: today,
    note: ""
  });

  const expenseTotal = expenses.reduce((s, e) => s + number(e.amount), 0);

  const saveExpense = () => {
    if (!form.title.trim() || number(form.amount) <= 0) {
      return flash("Enter expense title and a valid positive amount.");
    }
    const id = makeId("EXP");
    const amt = number(form.amount);
    setExpenses((old) => [
      {
        id,
        client_id: id,
        title: form.title.trim(),
        category: form.category || "Other",
        amount: amt,
        method: form.method || "Cash",
        payment_method: form.method || "Cash",
        date: form.date || today,
        note: form.note.trim(),
        createdById: activeUser?.id,
        createdByName: activeUser?.name || "Admin"
      },
      ...old
    ]);
    onLogActivity?.({
      activityType: "New Expense",
      recordType: "expense",
      recordId: id,
      recordNumber: id,
      amount: amt,
      description: `${form.title.trim()} (${form.category})`
    });
    setForm({ title: "", category: "Rent", amount: "", method: "Cash", date: today, note: "" });
    flash("Expense saved.");
  };

  const q = search.trim().toLowerCase();
  const rows = expenses.filter((e) =>
    [e.title, e.category, e.note].some((f) => String(f || "").toLowerCase().includes(q))
  );

  return (
    <>
      <div className="stats one">
        <Stat label="Recorded Expenses" value={money(expenseTotal, cur)} icon="−" tone="orange" foot={`${expenses.length} entries`} />
      </div>
      <div className="form-panel">
        <h3>Add Expense</h3>
        <div className="form-grid">
          <Field label="Expense Title *" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <SelectField
            label="Category"
            value={form.category}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, category: v })}
            options={["Rent", "Electricity", "Salaries", "Transport", "Tea / Food", "Maintenance", "Other"]}
          />
          <Field label="Amount *" type="number" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
          <SelectField label="Payment Method" value={form.method} allowEmpty={false} onChange={(v) => setForm({ ...form, method: v })} options={["Cash", "Bank Transfer", "Card", "Other"]} />
          <Field label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <Field label="Notes" value={form.note} onChange={(v) => setForm({ ...form, note: v })} />
        </div>
        <button type="button" className="btn primary" onClick={saveExpense}>
          Save Expense
        </button>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h3>Expense History ({rows.length})</h3>
          <Search value={search} setValue={setSearch} />
        </div>
        <CommonTable
          headers={["Date", "Title", "Category", "Method", "Notes", "Amount", "Action"]}
          rows={rows}
          renderRow={(e) => (
            <tr key={e.id}>
              <td>{dateOf(e.date)}</td>
              <td className="strong">{e.title}</td>
              <td>{e.category}</td>
              <td>{e.method || e.payment_method || "Cash"}</td>
              <td>{e.note || "-"}</td>
              <td className="strong">{money(e.amount, cur)}</td>
              <td>
                {canDelete && (
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={() => {
                      setExpenses((old) => old.filter((x) => x.id !== e.id));
                      flash("Expense removed.");
                    }}
                  >
                    Delete
                  </button>
                )}
              </td>
            </tr>
          )}
        />
      </section>
    </>
  );
}

export function AccountsView({
  products,
  purchases,
  invoices,
  setInvoices,
  payments,
  setPayments,
  supplierPayments,
  expenses,
  otherIncome,
  loans,
  loanInstallments,
  settings,
  makeId,
  today,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [form, setForm] = useState({
    invoice: "",
    amount: "",
    method: "Cash",
    date: today,
    reference: "",
    note: ""
  });

  const snap = computeFinancialSnapshot({
    products,
    purchases,
    invoices,
    payments,
    supplierPayments,
    expenses,
    otherIncome,
    loans,
    loanInstallments,
    dateFilter: "All Time"
  });

  const openInvoices = invoices.filter(
    (i) => i.status !== "Draft" && i.status !== "Rejected" && number(i.total) > number(i.paid)
  );

  const recordPayment = () => {
    const inv = invoices.find((i) => i.id === form.invoice);
    const amount = number(form.amount);
    if (!inv || amount <= 0) return flash("Select an invoice and enter a valid amount.");
    const remaining = number(inv.total) - number(inv.paid);
    if (amount > remaining) return flash("Payment cannot exceed remaining balance.");

    const paymentId = makeId("customer-payment");
    const newPaid = number(inv.paid) + amount;
    setInvoices((old) =>
      old.map((i) =>
        i.id === inv.id
          ? {
              ...i,
              paid: newPaid,
              paid_amount: newPaid,
              payment_status: paymentStatus(newPaid, i.total)
            }
          : i
      )
    );
    setPayments((old) => [
      {
        id: paymentId,
        client_id: paymentId,
        invoice: inv.id,
        invoice_id: inv.id,
        amount,
        method: form.method || "Cash",
        payment_method: form.method || "Cash",
        date: form.date || today,
        payment_date: form.date || today,
        reference_number: form.reference,
        notes: form.note
      },
      ...old
    ]);
    setForm({ invoice: "", amount: "", method: "Cash", date: today, reference: "", note: "" });
    flash("Customer payment recorded.");
  };

  return (
    <>
      <div className="stats" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <Stat label="Customer Receivables" value={money(snap.receivables, cur)} icon="◷" tone="orange" foot="Outstanding balances" />
        <Stat label="Cash in Hand" value={money(snap.cashInHand, cur)} icon="₨" tone="green" foot="Live net cash" />
        <Stat label="Bank Balance" value={money(snap.bankBalance, cur)} icon="▤" tone="blue" foot="Live net bank" />
        <Stat label="Card Balance" value={money(snap.cardBalance, cur)} icon="▣" tone="purple" foot="Live net card" />
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Customer Receivables ({openInvoices.length})</h3>
        </div>
        <CommonTable
          headers={["Invoice", "Customer", "Invoice Total", "Received", "Balance", "Status"]}
          rows={openInvoices}
          renderRow={(i) => (
            <tr key={i.id}>
              <td className="strong">{i.invoice_number || i.id}</td>
              <td>{i.customer}</td>
              <td>{money(i.total, cur)}</td>
              <td>{money(i.paid, cur)}</td>
              <td className="strong">{money(number(i.total) - number(i.paid), cur)}</td>
              <td><Status value={paymentStatus(i.paid, i.total)} /></td>
            </tr>
          )}
        />
      </section>

      <div className="form-panel">
        <h3>Record Customer Payment</h3>
        <div className="form-grid">
          <SelectField
            label="Invoice *"
            value={form.invoice}
            onChange={(v) => setForm({ ...form, invoice: v })}
            options={openInvoices.map((i) => ({
              value: i.id,
              label: `${i.invoice_number || i.id} · ${i.customer} (Bal: ${money(number(i.total) - number(i.paid), cur)})`
            }))}
          />
          <Field label="Amount *" type="number" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
          <SelectField label="Method" value={form.method} allowEmpty={false} onChange={(v) => setForm({ ...form, method: v })} options={["Cash", "Bank Transfer", "Card", "Other"]} />
          <Field label="Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <Field label="Reference Number" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
          <Field label="Notes" value={form.note} onChange={(v) => setForm({ ...form, note: v })} />
        </div>
        <button type="button" className="btn primary" onClick={recordPayment}>
          Record Payment
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Customer Payment History</h3>
        </div>
        <CommonTable
          headers={["Date", "Invoice", "Method", "Reference", "Amount"]}
          rows={payments}
          renderRow={(p) => (
            <tr key={p.id}>
              <td>{dateOf(p.date || p.payment_date)}</td>
              <td className="strong">{p.invoice || p.invoice_id}</td>
              <td>{p.method || p.payment_method || "Cash"}</td>
              <td>{p.reference_number || "-"}</td>
              <td className="strong">{money(p.amount, cur)}</td>
            </tr>
          )}
        />
      </section>
    </>
  );
}
