import { useState } from "react";
import { computeFinancialSnapshot, dateOf, money, number, paymentStatus } from "../utils/finance";
import { API_BASE, getAuthHeaders } from "../utils/invoiceShare";
import { CommonTable, Field, Modal, Search, SelectField, Stat, Status } from "./UI";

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
  canDelete,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [search, setSearch] = useState("");
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [purchaseMode, setPurchaseMode] = useState("Cash");
  const [form, setForm] = useState({
    supplier: "",
    product: "",
    reference: "",
    qty: "",
    cost: "",
    paid: "0",
    paymentMethod: "Cash",
    date: today,
    notes: ""
  });

  // Optional "+ Add Previous Bill" for Supplier / Party inside Purchases
  const [prevBillOpen, setPrevBillOpen] = useState(false);
  const [prevForm, setPrevForm] = useState({
    supplier: "",
    reference: "",
    date: today,
    description: "",
    qty: "1",
    total: "",
    paid: "0",
    notes: ""
  });
  const [addedPrevPurchases, setAddedPrevPurchases] = useState([]);

  // View & Delete Modals
  const [viewPurchase, setViewPurchase] = useState(null);
  const [deletePurchase, setDeletePurchase] = useState(null);

  // Supplier settlement form
  const [settleId, setSettleId] = useState("");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMethod, setSettleMethod] = useState("Cash");
  const [settleDate, setSettleDate] = useState(today);
  const [settleRef, setSettleRef] = useState("");
  const [settleNotes, setSettleNotes] = useState("");

  const resetPurchaseForm = () => {
    setEditingPurchase(null);
    setPurchaseMode("Cash");
    setForm({
      supplier: "",
      product: "",
      reference: "",
      qty: "",
      cost: "",
      paid: "0",
      paymentMethod: "Cash",
      date: today,
      notes: ""
    });
  };

  const currentTotal = number(form.qty) * number(form.cost);

  const savePreviousSupplierBill = () => {
    const supplierName = (prevForm.supplier || form.supplier || "").trim();
    if (!supplierName) {
      return flash("Select or enter a Supplier / Party name before adding a previous bill.");
    }
    const total = number(prevForm.total);
    const paid = number(prevForm.paid || 0);
    const qty = Math.max(1, number(prevForm.qty || 1));

    if (total <= 0) return flash("Enter a valid Previous Bill Total.");
    if (paid < 0 || paid > total) return flash("Paid amount must be between 0 and Total.");

    const refNo = prevForm.reference.trim() || makeId("PREV-PUR");
    const dup = purchases.find(
      (p) =>
        String(p.reference || "").toLowerCase() === refNo.toLowerCase() &&
        String(p.supplier || "").toLowerCase() === supplierName.toLowerCase()
    );
    if (dup) return flash(`Previous supplier bill # "${refNo}" already exists for ${supplierName}.`);

    const id = makeId("HIST-PUR");
    const record = {
      id,
      client_id: id,
      supplier: supplierName,
      product: prevForm.description.trim() || "Previous Supplier Bill",
      reference: refNo,
      qty,
      cost: total / qty,
      total_amount: total,
      date: prevForm.date || today,
      purchase_date: prevForm.date || today,
      paid,
      paid_amount: paid,
      initial_paid: paid,
      initial_paid_amount: paid,
      payment_method: "Cash",
      payment_status: paymentStatus(paid, total),
      purchaseType: paid <= 0 ? "Credit" : paid < total ? "Partial" : "Cash",
      isHistorical: true,
      is_historical: true,
      notes: prevForm.notes.trim(),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin"
    };

    setPurchases((old) => [record, ...old]);
    setAddedPrevPurchases((old) => [record, ...old]);
    onLogActivity?.({
      activityType: "Previous Supplier Bill",
      recordType: "purchase",
      recordId: id,
      recordNumber: refNo,
      amount: total,
      description: `Imported historical supplier bill ${refNo} for ${supplierName}`
    });

    setPrevForm({
      supplier: supplierName,
      reference: "",
      date: today,
      description: "",
      qty: "1",
      total: "",
      paid: "0",
      notes: ""
    });
    flash(`Previous supplier bill ${refNo} saved (current stock unchanged).`);
  };

  const savePurchase = () => {
    const qty = number(form.qty);
    const cost = number(form.cost);
    const total = qty * cost;
    const paid =
      purchaseMode === "Cash"
        ? total
        : purchaseMode === "Credit"
          ? 0
          : number(form.paid);

    const isHistEdit = Boolean(editingPurchase?.isHistorical || editingPurchase?.is_historical);
    const selectedProduct = products.find(
      (p) => p.name?.toLowerCase() === form.product?.toLowerCase()
    );

    if (!isHistEdit) {
      if (!form.product?.trim() || !selectedProduct) {
        return flash("Please select an existing product.");
      }
    }

    if (qty <= 0 || cost <= 0 || paid < 0) return flash("Enter valid quantity, cost, and paid amount.");
    if (paid > total) return flash("Paid amount cannot exceed purchase total.");

    if (editingPurchase) {
      const updated = {
        ...editingPurchase,
        supplier: form.supplier || editingPurchase.supplier || "-",
        product: isHistEdit ? form.product || editingPurchase.product : selectedProduct.name,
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
        purchaseType: purchaseMode === "Partial Payment" ? "Partial" : purchaseMode,
        notes: form.notes.trim()
      };

      if (!isHistEdit && selectedProduct) {
        const oldQty = number(editingPurchase.qty);
        const delta = qty - oldQty;
        if (delta !== 0) {
          setProducts((old) =>
            old.map((p) =>
              p.id === selectedProduct.id
                ? { ...p, qty: Math.max(0, number(p.qty) + delta), buy: cost }
                : p
            )
          );
        }
      }

      setPurchases((old) => old.map((x) => (x.id === editingPurchase.id ? updated : x)));
      resetPurchaseForm();
      flash("Purchase record updated.");
      return;
    }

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
      purchaseType: purchaseMode === "Partial Payment" ? "Partial" : purchaseMode,
      isHistorical: false,
      notes: form.notes.trim(),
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

    resetPurchaseForm();
    setAddedPrevPurchases([]);
    flash("Purchase recorded and stock increased.");
  };

  const confirmDeletePurchase = async () => {
    const p = deletePurchase;
    if (!p) return;

    const isHist = Boolean(p.isHistorical || p.is_historical);
    if (!isHist) {
      setProducts((old) =>
        old.map((prod) =>
          String(prod.id) === String(p.product_id) || prod.name === p.product
            ? { ...prod, qty: Math.max(0, number(prod.qty) - number(p.qty)) }
            : prod
        )
      );
    }

    setPurchases((old) => old.filter((x) => x.id !== p.id));
    setSupplierPayments((old) =>
      old.filter((sp) => String(sp.purchase || sp.purchase_id) !== String(p.id))
    );

    if (navigator.onLine) {
      fetch(`${API_BASE}/api/purchases/${encodeURIComponent(p.client_id || p.id)}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      }).catch(() => {});
    }

    setDeletePurchase(null);
    flash("Purchase record deleted.");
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
    [p.supplier, p.product, p.reference, p.payment_status].some((f) => String(f || "").toLowerCase().includes(q))
  );

  return (
    <>
      <div className="form-panel">
        <div className="panel-head">
          <div>
            <h3>{editingPurchase ? `Edit Purchase: ${editingPurchase.reference || editingPurchase.id}` : "Record Purchase / Stock In"}</h3>
            <p>Supports Cash, Credit & Partial payments plus optional historical supplier bills.</p>
          </div>
          {editingPurchase && (
            <button type="button" className="btn outline small" onClick={resetPurchaseForm}>
              Cancel Edit
            </button>
          )}
        </div>

        <div className="form-grid">
          <SelectField
            label="Supplier / Party"
            value={form.supplier}
            onChange={(v) => {
              setForm({ ...form, supplier: v });
              setPrevForm((pf) => ({ ...pf, supplier: v }));
            }}
            options={suppliers.map((s) => s.name)}
          />
          {editingPurchase?.isHistorical ? (
            <Field label="Historical Description" value={form.product} onChange={(v) => setForm({ ...form, product: v })} />
          ) : (
            <SelectField
              label="Select Product *"
              value={form.product}
              onChange={(v) => setForm({ ...form, product: v })}
              options={products.map((p) => p.name)}
            />
          )}
          <Field label="Invoice / Reference" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} />
          <Field label="Quantity" type="number" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} />
          <Field label="Unit Cost" type="number" value={form.cost} onChange={(v) => setForm({ ...form, cost: v })} />
          <SelectField
            label="Payment Mode"
            value={purchaseMode}
            allowEmpty={false}
            onChange={(m) => {
              setPurchaseMode(m);
              if (m === "Cash") setForm((f) => ({ ...f, paid: String(currentTotal) }));
              else if (m === "Credit") setForm((f) => ({ ...f, paid: "0" }));
            }}
            options={["Cash", "Credit", "Partial Payment"]}
          />
          <Field
            label={`Paid Amount (Total: ${money(currentTotal, cur)})`}
            type="number"
            disabled={purchaseMode === "Cash" || purchaseMode === "Credit"}
            value={purchaseMode === "Cash" ? String(currentTotal) : purchaseMode === "Credit" ? "0" : form.paid}
            onChange={(v) => setForm({ ...form, paid: v })}
          />
          <SelectField
            label="Payment Method"
            value={form.paymentMethod}
            allowEmpty={false}
            onChange={(v) => setForm({ ...form, paymentMethod: v })}
            options={["Cash", "Bank Transfer", "Card", "Other"]}
          />
          <Field label="Purchase Date" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <Field label="Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
        </div>

        {/* Optional + Add Previous Bill inside Purchases */}
        {!editingPurchase && (
          <div className="subpanel" style={{ marginBottom: 14 }}>
            <div className="panel-head" style={{ marginBottom: prevBillOpen ? 10 : 0 }}>
              <div>
                <h4>Optional: Previous Supplier / Party Bills</h4>
                <p className="muted">Record old supplier invoices & opening payables without increasing current stock.</p>
              </div>
              <button
                type="button"
                className={`btn small ${prevBillOpen ? "outline" : "light"}`}
                onClick={() => setPrevBillOpen((o) => !o)}
              >
                {prevBillOpen ? "Hide Previous Bill" : "+ Add Previous Bill"}
              </button>
            </div>
            {prevBillOpen && (
              <div style={{ marginTop: 10 }}>
                <div className="form-grid">
                  <Field
                    label="Party / Supplier Name *"
                    value={prevForm.supplier || form.supplier}
                    onChange={(v) => setPrevForm({ ...prevForm, supplier: v })}
                    placeholder="Supplier name"
                  />
                  <Field
                    label="Previous Bill / Reference #"
                    value={prevForm.reference}
                    onChange={(v) => setPrevForm({ ...prevForm, reference: v })}
                    placeholder="e.g. SUP-OLD-55"
                  />
                  <Field
                    label="Previous Transaction Date *"
                    type="date"
                    value={prevForm.date}
                    onChange={(v) => setPrevForm({ ...prevForm, date: v })}
                  />
                  <Field
                    label="Products / Purchase Description *"
                    value={prevForm.description}
                    onChange={(v) => setPrevForm({ ...prevForm, description: v })}
                    placeholder="e.g. Old stock balance"
                  />
                  <Field
                    label="Quantity (Optional)"
                    type="number"
                    value={prevForm.qty}
                    onChange={(v) => setPrevForm({ ...prevForm, qty: v })}
                  />
                  <Field
                    label="Total Amount *"
                    type="number"
                    value={prevForm.total}
                    onChange={(v) => setPrevForm({ ...prevForm, total: v })}
                  />
                  <Field
                    label="Paid Amount"
                    type="number"
                    value={prevForm.paid}
                    onChange={(v) => setPrevForm({ ...prevForm, paid: v })}
                  />
                  <Field
                    label="Remaining Payable"
                    value={money(Math.max(0, number(prevForm.total) - number(prevForm.paid)), cur)}
                    onChange={() => {}}
                    disabled
                  />
                  <Field
                    label="Notes"
                    value={prevForm.notes}
                    onChange={(v) => setPrevForm({ ...prevForm, notes: v })}
                  />
                </div>
                <div className="actions">
                  <button type="button" className="btn primary small" onClick={savePreviousSupplierBill}>
                    Save Previous Supplier Bill
                  </button>
                  <button type="button" className="btn outline small" onClick={() => setPrevBillOpen(false)}>
                    Skip & Continue Purchase
                  </button>
                </div>
                {addedPrevPurchases.length > 0 && (
                  <div className="notice" style={{ marginTop: 10, marginBottom: 0 }}>
                    Added {addedPrevPurchases.length} previous supplier bill(s): {addedPrevPurchases.map((p) => p.reference).join(", ")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <button type="button" className="btn primary" onClick={savePurchase}>
          {editingPurchase ? "Save Purchase Changes" : "Save Purchase"}
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Purchase & Previous Bills History ({rows.length})</h3>
          <Search value={search} setValue={setSearch} />
        </div>
        <CommonTable
          headers={["Date", "Type", "Supplier", "Product / Description", "Reference", "Total", "Paid", "Balance", "Status", "Actions"]}
          rows={rows}
          renderRow={(p) => {
            const total = number(p.total_amount) || number(p.qty) * number(p.cost);
            const balance = Math.max(0, total - number(p.paid));
            const isHist = Boolean(p.isHistorical || p.is_historical);
            return (
              <tr key={p.id}>
                <td>{dateOf(p.date)}</td>
                <td><span className="pill">{isHist ? "Previous Bill" : "Purchase"}</span></td>
                <td>{p.supplier}</td>
                <td className="strong">{p.product}</td>
                <td>{p.reference}</td>
                <td>{money(total, cur)}</td>
                <td>{money(p.paid, cur)}</td>
                <td className="strong">{money(balance, cur)}</td>
                <td><Status value={paymentStatus(p.paid, total)} /></td>
                <td className="actions">
                  <button type="button" className="btn outline small" onClick={() => setViewPurchase(p)}>View</button>
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => {
                      setEditingPurchase(p);
                      setForm({
                        supplier: p.supplier === "-" ? "" : p.supplier,
                        product: p.product || "",
                        reference: p.reference === "-" ? "" : p.reference,
                        qty: String(p.qty || 1),
                        cost: String(p.cost || 0),
                        paid: String(p.paid || 0),
                        paymentMethod: p.payment_method || "Cash",
                        date: dateOf(p.date) || today,
                        notes: p.notes || ""
                      });
                      const tot = number(p.total_amount) || number(p.qty) * number(p.cost);
                      const pd = number(p.paid);
                      setPurchaseMode(pd <= 0 ? "Credit" : pd < tot ? "Partial Payment" : "Cash");
                      window.scrollTo?.({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Edit
                  </button>
                  {canDelete && (
                    <button type="button" className="btn danger small" onClick={() => setDeletePurchase(p)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            );
          }}
        />
      </section>

      <div className="form-panel">
        <h3>Pay Supplier / Settle Purchase (Current or Previous Bill)</h3>
        <div className="form-grid">
          <label className="field">
            <span>Select Purchase / Bill *</span>
            <select value={settleId} onChange={(e) => setSettleId(e.target.value)}>
              <option value="">Select Purchase</option>
              {purchases
                .filter((p) => {
                  const total = number(p.total_amount) || number(p.qty) * number(p.cost);
                  return number(p.paid) < total;
                })
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.supplier} · {p.product} · {p.reference || p.id}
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

      <Modal
        open={Boolean(viewPurchase)}
        onClose={() => setViewPurchase(null)}
        title={`Purchase Details: ${viewPurchase?.reference || viewPurchase?.id || ""}`}
        subtitle={`${viewPurchase?.isHistorical ? "Historical Supplier Bill" : "Inventory Purchase"} · ${dateOf(viewPurchase?.date)}`}
      >
        {viewPurchase && (
          <div className="report-list">
            <div><span>Supplier</span><b>{viewPurchase.supplier}</b></div>
            <div><span>Product / Description</span><b>{viewPurchase.product}</b></div>
            <div><span>Quantity × Unit Cost</span><b>{viewPurchase.qty} × {money(viewPurchase.cost, cur)}</b></div>
            <div><span>Total Amount</span><b>{money(viewPurchase.total_amount || number(viewPurchase.qty) * number(viewPurchase.cost), cur)}</b></div>
            <div><span>Paid Amount</span><b>{money(viewPurchase.paid, cur)}</b></div>
            <div><span>Notes</span><b>{viewPurchase.notes || "-"}</b></div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deletePurchase)}
        onClose={() => setDeletePurchase(null)}
        title="Delete Purchase Record?"
        subtitle={`Are you sure you want to delete ${deletePurchase?.reference || deletePurchase?.id}? ${deletePurchase?.isHistorical ? "" : "Stock added by this purchase will be deducted."}`}
      >
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn outline" onClick={() => setDeletePurchase(null)}>Cancel</button>
          <button type="button" className="btn danger" onClick={confirmDeletePurchase}>Confirm Delete</button>
        </div>
      </Modal>
    </>
  );
}

export function SuppliersView({ suppliers, setSuppliers, purchases, supplierPayments, settings, canDelete, makeId, flash }) {
  const cur = settings?.currency || "PKR (Rs.)";
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", company: "", address: "" });
  const [historySupplier, setHistorySupplier] = useState(null);

  const supplierBills = (supplierName) =>
    purchases
      .filter((p) => String(p.supplier || "").trim().toLowerCase() === String(supplierName || "").trim().toLowerCase())
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  const supplierTotals = (supplierName) => {
    const bills = supplierBills(supplierName);
    const total = bills.reduce((s, p) => s + (number(p.total_amount) || number(p.qty) * number(p.cost)), 0);
    const paid = bills.reduce((s, p) => s + number(p.paid), 0);
    return { bills, total, paid, balance: Math.max(0, total - paid) };
  };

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

  const partyData = historySupplier ? supplierTotals(historySupplier.name) : null;
  const partyPayments = historySupplier
    ? supplierPayments.filter((sp) => String(sp.supplier || "").toLowerCase() === historySupplier.name.toLowerCase())
    : [];

  return (
    <>
      <div className="form-panel">
        <h3>Add Supplier / Party</h3>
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
          <h3>Suppliers / Parties ({rows.length})</h3>
          <Search value={search} setValue={setSearch} />
        </div>
        <CommonTable
          headers={["Name", "Phone", "Company", "Billed / Paid", "Outstanding Payable", "Actions"]}
          rows={rows}
          renderRow={(s) => {
            const t = supplierTotals(s.name);
            return (
              <tr key={s.id}>
                <td className="strong">{s.name}</td>
                <td>{s.phone || "-"}</td>
                <td>{s.company || "-"}</td>
                <td>{money(t.total, cur)} / {money(t.paid, cur)}</td>
                <td className="strong">{money(t.balance, cur)}</td>
                <td className="actions">
                  <button type="button" className="btn primary small" onClick={() => setHistorySupplier(s)}>
                    History / Bills
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn danger small"
                      onClick={() => {
                        if (window.confirm(`Delete supplier ${s.name}?`)) {
                          setSuppliers((old) => old.filter((x) => x.id !== s.id));
                          flash("Supplier removed.");
                        }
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

      <Modal
        open={Boolean(historySupplier && partyData)}
        onClose={() => setHistorySupplier(null)}
        wide
        title={`Party Ledger: ${historySupplier?.name || ""}`}
        subtitle={`Phone: ${historySupplier?.phone || "-"} | Company: ${historySupplier?.company || "-"}`}
      >
        {partyData && (
          <>
            <div className="stats" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginBottom: 14 }}>
              <Stat label="Total Billed" value={money(partyData.total, cur)} icon="▤" tone="blue" foot={`${partyData.bills.length} transactions`} />
              <Stat label="Total Paid" value={money(partyData.paid, cur)} icon="✓" tone="green" foot={`${partyPayments.length} settlements`} />
              <Stat label="Outstanding Payable" value={money(partyData.balance, cur)} icon="◷" tone="orange" foot="Current balance owed" />
            </div>
            <CommonTable
              headers={["Date", "Type", "Reference", "Description", "Total", "Paid", "Balance", "Status"]}
              rows={partyData.bills}
              emptyText="No purchases or previous bills found for this party."
              renderRow={(p) => {
                const tot = number(p.total_amount) || number(p.qty) * number(p.cost);
                const bal = Math.max(0, tot - number(p.paid));
                return (
                  <tr key={p.id}>
                    <td>{dateOf(p.date)}</td>
                    <td><span className="pill">{p.isHistorical ? "Previous Bill" : "Purchase"}</span></td>
                    <td className="strong">{p.reference || p.id}</td>
                    <td>{p.product}</td>
                    <td>{money(tot, cur)}</td>
                    <td>{money(p.paid, cur)}</td>
                    <td className="strong">{money(bal, cur)}</td>
                    <td><Status value={paymentStatus(p.paid, tot)} /></td>
                  </tr>
                );
              }}
            />
          </>
        )}
      </Modal>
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
  const [editingId, setEditingId] = useState(null);
  const [viewExpense, setViewExpense] = useState(null);
  const [deleteExpense, setDeleteExpense] = useState(null);
  const [form, setForm] = useState({
    title: "",
    category: "Rent",
    amount: "",
    method: "Cash",
    date: today,
    note: ""
  });

  const expenseTotal = expenses.reduce((s, e) => s + number(e.amount), 0);

  const resetForm = () => {
    setEditingId(null);
    setForm({ title: "", category: "Rent", amount: "", method: "Cash", date: today, note: "" });
  };

  const saveExpense = () => {
    if (!form.title.trim() || number(form.amount) <= 0) {
      return flash("Enter expense title and a valid positive amount.");
    }
    const amt = number(form.amount);
    const payload = {
      title: form.title.trim(),
      category: form.category || "Other",
      amount: amt,
      method: form.method || "Cash",
      payment_method: form.method || "Cash",
      date: form.date || today,
      note: form.note.trim(),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin"
    };

    if (editingId) {
      setExpenses((old) => old.map((x) => (x.id === editingId ? { ...x, ...payload } : x)));
      resetForm();
      flash("Expense updated.");
      return;
    }

    const id = makeId("EXP");
    setExpenses((old) => [{ id, client_id: id, ...payload }, ...old]);
    onLogActivity?.({
      activityType: "New Expense",
      recordType: "expense",
      recordId: id,
      recordNumber: id,
      amount: amt,
      description: `${form.title.trim()} (${form.category})`
    });
    resetForm();
    flash("Expense saved.");
  };

  const confirmDeleteExpense = async () => {
    if (!deleteExpense) return;
    setExpenses((old) => old.filter((x) => x.id !== deleteExpense.id));
    if (navigator.onLine) {
      fetch(`${API_BASE}/api/expenses/${encodeURIComponent(deleteExpense.client_id || deleteExpense.id)}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      }).catch(() => {});
    }
    setDeleteExpense(null);
    flash("Expense deleted.");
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
        <div className="panel-head">
          <h3>{editingId ? "Edit Expense" : "Add Expense"}</h3>
          {editingId && <button type="button" className="btn outline small" onClick={resetForm}>Cancel Edit</button>}
        </div>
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
          {editingId ? "Update Expense" : "Save Expense"}
        </button>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h3>Expense History ({rows.length})</h3>
          <Search value={search} setValue={setSearch} />
        </div>
        <CommonTable
          headers={["Date", "Title", "Category", "Method", "Notes", "Amount", "Actions"]}
          rows={rows}
          renderRow={(e) => (
            <tr key={e.id}>
              <td>{dateOf(e.date)}</td>
              <td className="strong">{e.title}</td>
              <td>{e.category}</td>
              <td>{e.method || e.payment_method || "Cash"}</td>
              <td>{e.note || "-"}</td>
              <td className="strong">{money(e.amount, cur)}</td>
              <td className="actions">
                <button type="button" className="btn outline small" onClick={() => setViewExpense(e)}>View</button>
                <button
                  type="button"
                  className="btn outline small"
                  onClick={() => {
                    setEditingId(e.id);
                    setForm({
                      title: e.title || "",
                      category: e.category || "Other",
                      amount: String(e.amount || ""),
                      method: e.method || "Cash",
                      date: dateOf(e.date) || today,
                      note: e.note || ""
                    });
                  }}
                >
                  Edit
                </button>
                {canDelete && (
                  <button type="button" className="btn danger small" onClick={() => setDeleteExpense(e)}>
                    Delete
                  </button>
                )}
              </td>
            </tr>
          )}
        />
      </section>

      <Modal open={Boolean(viewExpense)} onClose={() => setViewExpense(null)} title={viewExpense?.title || "Expense"}>
        {viewExpense && (
          <div className="report-list">
            <div><span>Date</span><b>{dateOf(viewExpense.date)}</b></div>
            <div><span>Category</span><b>{viewExpense.category}</b></div>
            <div><span>Method</span><b>{viewExpense.method || "Cash"}</b></div>
            <div><span>Amount</span><b>{money(viewExpense.amount, cur)}</b></div>
            <div><span>Notes</span><b>{viewExpense.note || "-"}</b></div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(deleteExpense)} onClose={() => setDeleteExpense(null)} title="Delete Expense?" subtitle={`Delete "${deleteExpense?.title}" (${money(deleteExpense?.amount, cur)})?`}>
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn outline" onClick={() => setDeleteExpense(null)}>Cancel</button>
          <button type="button" className="btn danger" onClick={confirmDeleteExpense}>Confirm Delete</button>
        </div>
      </Modal>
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
          headers={["Invoice", "Type", "Customer", "Invoice Total", "Received", "Balance", "Status"]}
          rows={openInvoices}
          renderRow={(i) => (
            <tr key={i.id}>
              <td className="strong">{i.invoice_number || i.id}</td>
              <td><span className="pill">{i.isHistorical ? "Previous Bill" : "Current"}</span></td>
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
