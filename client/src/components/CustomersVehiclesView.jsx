import { useState } from "react";
import { dateOf, money, number, paymentStatus } from "../utils/finance";
import { saveInvoiceAsPdf } from "../utils/pdfExport";
import { printInvoiceDocument } from "../utils/printTemplate";
import { CommonTable, Field, Modal, Search, SelectField, Stat, Status } from "./UI";

const VEHICLE_TYPES = ["Car", "Bike / Motorcycle", "SUV / Jeep", "Pickup / Van", "Truck / Bus", "Tractor", "Other"];

export function CustomersVehiclesView({
  customers,
  setCustomers,
  vehicles,
  setVehicles,
  invoices,
  setInvoices,
  payments,
  setPayments,
  settings,
  activeUser,
  canDelete,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const opt = settings?.optionalFields || {};
  const cur = settings?.currency || "PKR (Rs.)";
  const showVehicles = opt.vehicleManagement !== false;
  const showMeter = Boolean(opt.meterReading);
  const showNextOil = Boolean(opt.nextOilChange);

  const [search, setSearch] = useState("");
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [custForm, setCustForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    notes: ""
  });

  // Inline initial vehicle while creating customer
  const [initVeh, setInitVeh] = useState({
    make: "",
    model: "",
    type: "Car",
    reg: "",
    mileage: "",
    next: ""
  });

  // Modal to add/edit vehicle for an existing customer
  const [vehModalCustomer, setVehModalCustomer] = useState(null);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [vehForm, setVehForm] = useState({
    make: "",
    model: "",
    type: "Car",
    reg: "",
    mileage: "",
    next: ""
  });

  // Party-wise Customer History Modal
  const [historyCustomer, setHistoryCustomer] = useState(null);
  const [selectedBillDetail, setSelectedBillDetail] = useState(null);
  const [payModalBill, setPayModalBill] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "Cash", date: today, notes: "" });

  // Vehicle History Modal + Add Previous Service Bill
  const [historyVehicle, setHistoryVehicle] = useState(null);
  const [vehPrevOpen, setVehPrevOpen] = useState(false);
  const [vehPrevForm, setVehPrevForm] = useState({
    invoiceNumber: "",
    date: today,
    serviceDesc: "",
    productsUsed: "",
    total: "",
    paid: "0",
    mileage: "",
    notes: ""
  });

  const getCustomerVehicles = (customer) =>
    vehicles.filter(
      (v) =>
        (v.customerId && String(v.customerId) === String(customer.id)) ||
        (!v.customerId &&
          v.owner &&
          customer.name &&
          v.owner.trim().toLowerCase() === customer.name.trim().toLowerCase())
    );

  const getCustomerBills = (customer) => {
    if (!customer) return [];
    return invoices
      .filter(
        (inv) =>
          inv.status !== "Draft" &&
          inv.status !== "Rejected" &&
          ((inv.customerId && String(inv.customerId) === String(customer.id)) ||
            (inv.phone && customer.phone && inv.phone.trim() === customer.phone.trim()) ||
            (inv.customer && customer.name && inv.customer.trim().toLowerCase() === customer.name.trim().toLowerCase()))
      )
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  };

  const getVehicleBills = (vehicle) => {
    if (!vehicle) return [];
    const reg = String(vehicle.reg || "").trim().toLowerCase();
    return invoices
      .filter(
        (inv) =>
          inv.status !== "Draft" &&
          inv.status !== "Rejected" &&
          reg &&
          String(inv.vehicle || "").trim().toLowerCase() === reg
      )
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  };

  const saveCustomer = () => {
    const name = custForm.name.trim();
    const phone = custForm.phone.trim();
    if (!name || !phone) {
      return flash("Customer Name and Phone Number are required.");
    }

    const duplicate = customers.find(
      (c) =>
        c.id !== editingCustomer?.id &&
        ((phone && c.phone?.trim() === phone) ||
          (c.name?.trim().toLowerCase() === name.toLowerCase() && c.phone?.trim() === phone))
    );
    if (duplicate) {
      return flash(`A customer with phone "${phone}" already exists (${duplicate.name}). Please edit the existing record instead.`);
    }

    if (editingCustomer) {
      setCustomers((old) =>
        old.map((c) =>
          c.id === editingCustomer.id
            ? {
                ...c,
                name,
                phone,
                email: custForm.email.trim(),
                address: custForm.address.trim(),
                notes: custForm.notes.trim()
              }
            : c
        )
      );
      setVehicles((old) =>
        old.map((v) =>
          String(v.customerId) === String(editingCustomer.id)
            ? { ...v, owner: name }
            : v
        )
      );
      setEditingCustomer(null);
      setCustForm({ name: "", phone: "", email: "", address: "", notes: "" });
      flash("Customer updated.");
      return;
    }

    const custId = makeId("cust");
    const newCust = {
      id: custId,
      client_id: custId,
      name,
      phone,
      email: custForm.email.trim(),
      address: custForm.address.trim(),
      notes: custForm.notes.trim()
    };
    setCustomers((old) => [newCust, ...old]);

    if (showVehicles && initVeh.reg.trim()) {
      const vehId = makeId("veh");
      setVehicles((old) => [
        {
          id: vehId,
          client_id: vehId,
          customerId: custId,
          customer_client_id: custId,
          owner: name,
          make: initVeh.make.trim(),
          company: initVeh.make.trim(),
          model: initVeh.model.trim(),
          type: initVeh.type || "Car",
          reg: initVeh.reg.trim().toUpperCase(),
          mileage: number(initVeh.mileage),
          next: number(initVeh.next)
        },
        ...old
      ]);
    }

    onLogActivity?.({
      activityType: "New Customer",
      recordType: "customer",
      recordId: custId,
      recordNumber: phone,
      amount: 0,
      description: `Added customer ${name}`
    });

    setCustForm({ name: "", phone: "", email: "", address: "", notes: "" });
    setInitVeh({ make: "", model: "", type: "Car", reg: "", mileage: "", next: "" });
    flash("Customer saved successfully.");
  };

  const openAddVehicleModal = (customer) => {
    setVehModalCustomer(customer);
    setEditingVehicle(null);
    setVehForm({ make: "", model: "", type: "Car", reg: "", mileage: "", next: "" });
  };

  const openEditVehicleModal = (customer, vehicle) => {
    setVehModalCustomer(customer);
    setEditingVehicle(vehicle);
    setVehForm({
      make: vehicle.make || vehicle.company || "",
      model: vehicle.model || "",
      type: vehicle.type || "Car",
      reg: vehicle.reg || "",
      mileage: vehicle.mileage ?? "",
      next: vehicle.next ?? ""
    });
  };

  const saveVehicle = (e) => {
    e.preventDefault();
    if (!vehModalCustomer) return;
    const reg = vehForm.reg.trim().toUpperCase();
    if (!reg) return flash("Vehicle Registration Number is required.");

    if (editingVehicle) {
      setVehicles((old) =>
        old.map((v) =>
          v.id === editingVehicle.id
            ? {
                ...v,
                customerId: vehModalCustomer.id,
                customer_client_id: vehModalCustomer.client_id || vehModalCustomer.id,
                owner: vehModalCustomer.name,
                make: vehForm.make.trim(),
                company: vehForm.make.trim(),
                model: vehForm.model.trim(),
                type: vehForm.type || "Car",
                reg,
                mileage: number(vehForm.mileage),
                next: number(vehForm.next)
              }
            : v
        )
      );
      flash("Vehicle updated.");
    } else {
      const duplicateVeh = vehicles.find(
        (v) => String(v.reg || "").trim().toUpperCase() === reg
      );
      if (duplicateVeh) {
        return flash(`Vehicle registration "${reg}" already exists (${duplicateVeh.owner}).`);
      }

      const vehId = makeId("veh");
      setVehicles((old) => [
        {
          id: vehId,
          client_id: vehId,
          customerId: vehModalCustomer.id,
          customer_client_id: vehModalCustomer.client_id || vehModalCustomer.id,
          owner: vehModalCustomer.name,
          make: vehForm.make.trim(),
          company: vehForm.make.trim(),
          model: vehForm.model.trim(),
          type: vehForm.type || "Car",
          reg,
          mileage: number(vehForm.mileage),
          next: number(vehForm.next)
        },
        ...old
      ]);
      flash(`Vehicle ${reg} added to ${vehModalCustomer.name}.`);
    }
    setVehModalCustomer(null);
    setEditingVehicle(null);
  };

  const saveVehiclePreviousBill = (e) => {
    e.preventDefault();
    if (!historyVehicle) return;
    const total = number(vehPrevForm.total);
    const paid = number(vehPrevForm.paid || 0);
    if (total <= 0) return flash("Enter a valid previous service bill total.");
    if (paid < 0 || paid > total) return flash("Paid amount must be between 0 and total.");

    const ownerCust = customers.find(
      (c) =>
        (historyVehicle.customerId && String(c.id) === String(historyVehicle.customerId)) ||
        c.name?.toLowerCase() === historyVehicle.owner?.toLowerCase()
    );
    const invNo = vehPrevForm.invoiceNumber.trim() || makeId("PREV-SVC");
    const id = makeId("HIST-INV");
    const desc = [vehPrevForm.serviceDesc.trim(), vehPrevForm.productsUsed.trim()].filter(Boolean).join(" — ") || "Previous Vehicle Service";

    const histInv = {
      id,
      client_id: id,
      invoice_number: invNo,
      customerId: ownerCust?.id || historyVehicle.customerId || null,
      customer: ownerCust?.name || historyVehicle.owner || "Customer",
      customer_name: ownerCust?.name || historyVehicle.owner || "Customer",
      phone: ownerCust?.phone || "",
      vehicle: historyVehicle.reg,
      vehicleMake: historyVehicle.make || historyVehicle.company || "",
      vehicleModel: historyVehicle.model || "",
      mileage: number(vehPrevForm.mileage),
      service: vehPrevForm.serviceDesc.trim() || "Previous Service",
      date: vehPrevForm.date || today,
      dateTime: `${vehPrevForm.date || today} (Historical)`,
      invoice_date: vehPrevForm.date || today,
      subtotal: total,
      discount: 0,
      tax: 0,
      total,
      total_amount: total,
      paid,
      paid_amount: paid,
      paymentMethod: "Cash",
      payment_method: "Cash",
      payment_status: paymentStatus(paid, total),
      saleType: paid <= 0 ? "Credit" : paid < total ? "Partial" : "Cash",
      status: "Approved",
      isHistorical: true,
      is_historical: true,
      notes: vehPrevForm.notes.trim(),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin",
      items: [
        {
          product: desc,
          item_name: desc,
          qty: 1,
          quantity: 1,
          price: total,
          unit_price: total,
          discount: 0,
          unit_cost: 0,
          total,
          total_price: total
        }
      ]
    };

    setInvoices((old) => [histInv, ...old]);
    setVehPrevForm({
      invoiceNumber: "",
      date: today,
      serviceDesc: "",
      productsUsed: "",
      total: "",
      paid: "0",
      mileage: "",
      notes: ""
    });
    setVehPrevOpen(false);
    flash(`Previous vehicle service bill ${invNo} added (no stock deducted).`);
  };

  const recordBillPayment = (e) => {
    e.preventDefault();
    if (!payModalBill) return;
    const amt = number(payForm.amount);
    const rem = Math.max(0, number(payModalBill.total) - number(payModalBill.paid));
    if (amt <= 0 || amt > rem) return flash(`Enter a payment between 1 and ${money(rem, cur)}.`);

    const payId = makeId("customer-payment");
    const newPaid = number(payModalBill.paid) + amt;
    setInvoices((old) =>
      old.map((i) =>
        i.id === payModalBill.id
          ? { ...i, paid: newPaid, paid_amount: newPaid, payment_status: paymentStatus(newPaid, i.total) }
          : i
      )
    );
    setPayments((old) => [
      {
        id: payId,
        client_id: payId,
        invoice: payModalBill.id,
        invoice_id: payModalBill.id,
        amount: amt,
        method: payForm.method || "Cash",
        payment_method: payForm.method || "Cash",
        date: payForm.date || today,
        payment_date: payForm.date || today,
        notes: payForm.notes || "Customer balance payment"
      },
      ...old
    ]);
    setPayModalBill(null);
    setPayForm({ amount: "", method: "Cash", date: today, notes: "" });
    flash("Customer payment recorded.");
  };

  const q = search.trim().toLowerCase();
  const filteredCustomers = customers.filter((c) => {
    if (!q) return true;
    const custMatch = [c.name, c.phone, c.email, c.address, c.notes]
      .some((f) => String(f || "").toLowerCase().includes(q));
    const vehMatch = getCustomerVehicles(c).some((v) =>
      [v.reg, v.make, v.company, v.model, v.type]
        .some((f) => String(f || "").toLowerCase().includes(q))
    );
    return custMatch || vehMatch;
  });

  const histBills = historyCustomer ? getCustomerBills(historyCustomer) : [];
  const histBillIds = new Set(histBills.map((b) => String(b.id)));
  const histPayments = payments.filter((p) => histBillIds.has(String(p.invoice || p.invoice_id)));
  const histBilled = histBills.reduce((s, b) => s + number(b.total), 0);
  const histPaid = histBills.reduce((s, b) => s + number(b.paid), 0);
  const histBal = Math.max(0, histBilled - histPaid);

  const vehBills = historyVehicle ? getVehicleBills(historyVehicle) : [];

  return (
    <>
      <div className="form-panel">
        <div className="panel-head">
          <div>
            <h3>{editingCustomer ? `Edit Customer: ${editingCustomer.name}` : "Add Customer & Vehicle"}</h3>
            <p>Manage customers, party balances, and attach multiple vehicles per customer.</p>
          </div>
          {editingCustomer && (
            <button
              type="button"
              className="btn outline small"
              onClick={() => {
                setEditingCustomer(null);
                setCustForm({ name: "", phone: "", email: "", address: "", notes: "" });
              }}
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="form-grid">
          <Field
            label="Customer Name *"
            value={custForm.name}
            onChange={(v) => setCustForm({ ...custForm, name: v })}
            placeholder="Full name"
          />
          <Field
            label="Phone Number *"
            value={custForm.phone}
            onChange={(v) => setCustForm({ ...custForm, phone: v })}
            placeholder="03xx-xxxxxxx"
          />
          <Field
            label="Email (Optional)"
            value={custForm.email}
            onChange={(v) => setCustForm({ ...custForm, email: v })}
          />
          <Field
            label="Address (Optional)"
            value={custForm.address}
            onChange={(v) => setCustForm({ ...custForm, address: v })}
          />
          <Field
            label="Notes"
            value={custForm.notes}
            onChange={(v) => setCustForm({ ...custForm, notes: v })}
            placeholder="Customer preferences or remarks"
          />
        </div>

        {showVehicles && !editingCustomer && (
          <>
            <h3 className="subheading">Initial Vehicle (Optional — you can add more anytime)</h3>
            <div className="form-grid">
              <Field
                label="Registration Number"
                value={initVeh.reg}
                onChange={(v) => setInitVeh({ ...initVeh, reg: v })}
                placeholder="e.g. LEA-2024"
              />
              <Field
                label="Vehicle Make"
                value={initVeh.make}
                onChange={(v) => setInitVeh({ ...initVeh, make: v })}
                placeholder="e.g. Toyota / Honda / Suzuki"
              />
              <Field
                label="Vehicle Model"
                value={initVeh.model}
                onChange={(v) => setInitVeh({ ...initVeh, model: v })}
                placeholder="e.g. Corolla / Civic / Alto"
              />
              <SelectField
                label="Vehicle Type"
                value={initVeh.type}
                allowEmpty={false}
                onChange={(v) => setInitVeh({ ...initVeh, type: v })}
                options={VEHICLE_TYPES}
              />
              {showMeter && (
                <Field
                  label="Meter Reading (km)"
                  type="number"
                  value={initVeh.mileage}
                  onChange={(v) => setInitVeh({ ...initVeh, mileage: v })}
                />
              )}
              {showNextOil && (
                <Field
                  label="Next Oil Change (km)"
                  type="number"
                  value={initVeh.next}
                  onChange={(v) => setInitVeh({ ...initVeh, next: v })}
                />
              )}
            </div>
          </>
        )}

        <button type="button" className="btn primary" onClick={saveCustomer}>
          {editingCustomer ? "Update Customer" : "Save Customer"}
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Customers & Registered Vehicles ({filteredCustomers.length})</h3>
            <p>Click "History / Bills" for party-wise transaction ledger, or "History" on any vehicle.</p>
          </div>
          <Search
            value={search}
            setValue={setSearch}
            placeholder="Search name, phone or reg..."
          />
        </div>

        <CommonTable
          headers={[
            "Customer",
            "Phone",
            "Billed / Paid / Balance",
            ...(showVehicles ? ["Vehicles"] : []),
            "Actions"
          ]}
          rows={filteredCustomers}
          renderRow={(c) => {
            const cVehicles = getCustomerVehicles(c);
            const cBills = getCustomerBills(c);
            const billed = cBills.reduce((s, b) => s + number(b.total), 0);
            const paid = cBills.reduce((s, b) => s + number(b.paid), 0);
            const bal = Math.max(0, billed - paid);
            return (
              <tr key={c.id}>
                <td>
                  <div className="strong">{c.name}</div>
                  {c.email && <div className="muted">{c.email}</div>}
                  {c.address && <div className="muted">{c.address}</div>}
                </td>
                <td>{c.phone}</td>
                <td>
                  <div>Billed: <b>{money(billed, cur)}</b> · Paid: {money(paid, cur)}</div>
                  <div>
                    Balance: <b style={{ color: bal > 0 ? "#c34b47" : "#168553" }}>{money(bal, cur)}</b>{" "}
                    <Status value={billed === 0 ? "Paid" : paymentStatus(paid, billed)} />
                  </div>
                </td>
                {showVehicles && (
                  <td style={{ whiteSpace: "normal", minWidth: 260 }}>
                    {cVehicles.length === 0 ? (
                      <span className="muted">No vehicles</span>
                    ) : (
                      <div className="vehicle-chips">
                        {cVehicles.map((v) => (
                          <div key={v.id} className="vehicle-chip">
                            <div>
                              <b>{v.reg}</b> · {[v.make || v.company, v.model, v.type].filter(Boolean).join(" ")}
                              {(showMeter && v.mileage) || (showNextOil && v.next) ? (
                                <div className="muted">
                                  {showMeter && v.mileage ? `Meter: ${v.mileage} km ` : ""}
                                  {showNextOil && v.next ? `· Next Oil: ${v.next} km` : ""}
                                </div>
                              ) : null}
                            </div>
                            <div className="actions">
                              <button
                                type="button"
                                className="btn light small"
                                onClick={() => {
                                  setHistoryVehicle(v);
                                  setVehPrevOpen(false);
                                }}
                              >
                                History
                              </button>
                              <button
                                type="button"
                                className="btn outline small"
                                onClick={() => openEditVehicleModal(c, v)}
                              >
                                Edit
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  className="btn danger small"
                                  onClick={() => {
                                    if (window.confirm(`Remove vehicle ${v.reg}?`)) {
                                      setVehicles((old) => old.filter((x) => x.id !== v.id));
                                      flash("Vehicle removed.");
                                    }
                                  }}
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                )}
                <td className="actions">
                  <button
                    type="button"
                    className="btn primary small"
                    onClick={() => setHistoryCustomer(c)}
                  >
                    History / Bills
                  </button>
                  {showVehicles && (
                    <button
                      type="button"
                      className="btn light small"
                      onClick={() => openAddVehicleModal(c)}
                    >
                      + Vehicle
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => {
                      setEditingCustomer(c);
                      setCustForm({
                        name: c.name || "",
                        phone: c.phone || "",
                        email: c.email || "",
                        address: c.address || "",
                        notes: c.notes || ""
                      });
                    }}
                  >
                    Edit
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn danger small"
                      onClick={() => {
                        if (window.confirm(`Delete customer ${c.name}?`)) {
                          setCustomers((old) => old.filter((x) => x.id !== c.id));
                          flash("Customer removed.");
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

      {/* Customer Party-Wise Billing & History Modal */}
      <Modal
        open={Boolean(historyCustomer)}
        onClose={() => setHistoryCustomer(null)}
        wide
        title={`Party Ledger: ${historyCustomer?.name || ""}`}
        subtitle={`Phone: ${historyCustomer?.phone || "-"} | Address: ${historyCustomer?.address || "-"}`}
      >
        {historyCustomer && (
          <>
            <div className="stats" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", marginBottom: 14 }}>
              <Stat label="Total Billed" value={money(histBilled, cur)} icon="▤" tone="blue" foot={`${histBills.length} bills`} />
              <Stat label="Total Paid" value={money(histPaid, cur)} icon="✓" tone="green" foot={`${histPayments.length} payment records`} />
              <Stat label="Remaining Balance" value={money(histBal, cur)} icon="◷" tone="orange" foot="Outstanding" />
              <Stat label="Account Status" value={histBilled === 0 ? "Clear" : paymentStatus(histPaid, histBilled)} icon="◈" tone="purple" foot="Party status" />
            </div>

            <CommonTable
              headers={["Date", "Bill #", "Type", "Vehicle", "Total", "Paid", "Balance", "Status", "Actions"]}
              rows={histBills}
              emptyText="No bills recorded for this customer yet."
              renderRow={(b) => {
                const bal = Math.max(0, number(b.total) - number(b.paid));
                return (
                  <tr key={b.id}>
                    <td>{dateOf(b.date)}</td>
                    <td className="strong">{b.invoice_number || b.id}</td>
                    <td><span className="pill">{b.isHistorical ? "Previous Bill" : "New Bill"}</span></td>
                    <td>{b.vehicle || "-"}</td>
                    <td>{money(b.total, cur)}</td>
                    <td>{money(b.paid, cur)}</td>
                    <td className="strong">{money(bal, cur)}</td>
                    <td><Status value={b.payment_status || paymentStatus(b.paid, b.total)} /></td>
                    <td className="actions">
                      <button type="button" className="btn outline small" onClick={() => setSelectedBillDetail(b)}>
                        View
                      </button>
                      <button type="button" className="btn light small" onClick={() => saveInvoiceAsPdf(b, settings)}>
                        PDF
                      </button>
                      <button type="button" className="btn light small" onClick={() => printInvoiceDocument(b, settings)}>
                        Print
                      </button>
                      {bal > 0 && (
                        <button
                          type="button"
                          className="btn primary small"
                          onClick={() => {
                            setPayModalBill(b);
                            setPayForm({ amount: String(bal), method: "Cash", date: today, notes: "" });
                          }}
                        >
                          Pay
                        </button>
                      )}
                    </td>
                  </tr>
                );
              }}
            />
          </>
        )}
      </Modal>

      {/* Vehicle Service & Bill History Modal (+ Previous Vehicle Bill) */}
      <Modal
        open={Boolean(historyVehicle)}
        onClose={() => setHistoryVehicle(null)}
        wide
        title={`Vehicle Service History: ${historyVehicle?.reg || ""}`}
        subtitle={`Owner: ${historyVehicle?.owner || "-"} · ${[historyVehicle?.make || historyVehicle?.company, historyVehicle?.model, historyVehicle?.type].filter(Boolean).join(" ")}`}
      >
        {historyVehicle && (
          <>
            <div className="panel-head">
              <div>
                <b>Current Meter:</b> {historyVehicle.mileage || 0} km · <b>Next Oil Change:</b> {historyVehicle.next || 0} km
              </div>
              <button
                type="button"
                className="btn light small"
                onClick={() => setVehPrevOpen((o) => !o)}
              >
                {vehPrevOpen ? "Hide Previous Bill Form" : "+ Add Previous Service Bill"}
              </button>
            </div>

            {vehPrevOpen && (
              <form onSubmit={saveVehiclePreviousBill} className="subpanel" style={{ marginBottom: 14 }}>
                <h4>Add Previous Vehicle Service Bill (Does Not Deduct Stock)</h4>
                <div className="form-grid">
                  <Field label="Previous Service Date *" type="date" value={vehPrevForm.date} onChange={(v) => setVehPrevForm({ ...vehPrevForm, date: v })} />
                  <Field label="Previous Invoice # (Optional)" value={vehPrevForm.invoiceNumber} onChange={(v) => setVehPrevForm({ ...vehPrevForm, invoiceNumber: v })} />
                  <Field label="Service Description *" value={vehPrevForm.serviceDesc} onChange={(v) => setVehPrevForm({ ...vehPrevForm, serviceDesc: v })} placeholder="e.g. Full Oil & Filter Service" />
                  <Field label="Products Used (Optional)" value={vehPrevForm.productsUsed} onChange={(v) => setVehPrevForm({ ...vehPrevForm, productsUsed: v })} />
                  <Field label="Previous Bill Total *" type="number" value={vehPrevForm.total} onChange={(v) => setVehPrevForm({ ...vehPrevForm, total: v })} />
                  <Field label="Paid Amount" type="number" value={vehPrevForm.paid} onChange={(v) => setVehPrevForm({ ...vehPrevForm, paid: v })} />
                  {showMeter && (
                    <Field label="Meter Reading (km)" type="number" value={vehPrevForm.mileage} onChange={(v) => setVehPrevForm({ ...vehPrevForm, mileage: v })} />
                  )}
                  <Field label="Notes" value={vehPrevForm.notes} onChange={(v) => setVehPrevForm({ ...vehPrevForm, notes: v })} />
                </div>
                <button type="submit" className="btn primary small">Save Previous Service Bill</button>
              </form>
            )}

            <CommonTable
              headers={["Date", "Invoice #", "Type", "Service / Items", "Meter", "Total", "Paid", "Balance", "Status"]}
              rows={vehBills}
              emptyText="No service or invoice history recorded for this vehicle yet."
              renderRow={(b) => {
                const bal = Math.max(0, number(b.total) - number(b.paid));
                return (
                  <tr key={b.id}>
                    <td>{dateOf(b.date)}</td>
                    <td className="strong">{b.invoice_number || b.id}</td>
                    <td><span className="pill">{b.isHistorical ? "Previous Service" : "Current"}</span></td>
                    <td>{(b.items || []).map((i) => i.product || i.item_name).join(", ") || b.service}</td>
                    <td>{b.mileage || "-"}</td>
                    <td>{money(b.total, cur)}</td>
                    <td>{money(b.paid, cur)}</td>
                    <td className="strong">{money(bal, cur)}</td>
                    <td><Status value={b.payment_status || paymentStatus(b.paid, b.total)} /></td>
                  </tr>
                );
              }}
            />
          </>
        )}
      </Modal>

      {/* View Individual Bill Modal */}
      <Modal
        open={Boolean(selectedBillDetail)}
        onClose={() => setSelectedBillDetail(null)}
        title={`Bill ${selectedBillDetail?.invoice_number || selectedBillDetail?.id || ""}`}
        subtitle={`Date: ${dateOf(selectedBillDetail?.date)} · ${selectedBillDetail?.isHistorical ? "Previous Historical Bill" : "Current Bill"}`}
      >
        {selectedBillDetail && (
          <>
            <div className="report-list" style={{ marginBottom: 10 }}>
              <div><span>Total</span><b>{money(selectedBillDetail.total, cur)}</b></div>
              <div><span>Paid</span><b>{money(selectedBillDetail.paid, cur)}</b></div>
              <div><span>Balance</span><b>{money(Math.max(0, number(selectedBillDetail.total) - number(selectedBillDetail.paid)), cur)}</b></div>
              {selectedBillDetail.notes && <div><span>Notes</span><b>{selectedBillDetail.notes}</b></div>}
            </div>
            <CommonTable
              headers={["Item / Description", "Qty", "Price", "Total"]}
              rows={selectedBillDetail.items || []}
              renderRow={(it, idx) => (
                <tr key={idx}>
                  <td>{it.product || it.item_name}</td>
                  <td>{it.qty}</td>
                  <td>{money(it.price, cur)}</td>
                  <td>{money(it.total, cur)}</td>
                </tr>
              )}
            />
          </>
        )}
      </Modal>

      {/* Record Payment on Unpaid Bill */}
      <Modal
        open={Boolean(payModalBill)}
        onClose={() => setPayModalBill(null)}
        title={`Record Payment — ${payModalBill?.invoice_number || payModalBill?.id || ""}`}
        subtitle={`Remaining Balance: ${money(Math.max(0, number(payModalBill?.total) - number(payModalBill?.paid)), cur)}`}
      >
        <form onSubmit={recordBillPayment}>
          <div className="form-grid">
            <Field label="Amount *" type="number" value={payForm.amount} onChange={(v) => setPayForm({ ...payForm, amount: v })} />
            <SelectField label="Method" value={payForm.method} allowEmpty={false} onChange={(v) => setPayForm({ ...payForm, method: v })} options={["Cash", "Bank Transfer", "Card", "Other"]} />
            <Field label="Date" type="date" value={payForm.date} onChange={(v) => setPayForm({ ...payForm, date: v })} />
            <Field label="Notes" value={payForm.notes} onChange={(v) => setPayForm({ ...payForm, notes: v })} />
          </div>
          <button type="submit" className="btn primary full">Save Payment</button>
        </form>
      </Modal>

      {/* Add / Edit Vehicle Modal */}
      <Modal
        open={Boolean(vehModalCustomer)}
        onClose={() => setVehModalCustomer(null)}
        title={editingVehicle ? "Edit Vehicle" : `Add Vehicle for ${vehModalCustomer?.name || ""}`}
        subtitle="One customer can have multiple registered vehicles."
      >
        <form onSubmit={saveVehicle}>
          <div className="form-grid">
            <Field
              label="Registration Number *"
              value={vehForm.reg}
              onChange={(v) => setVehForm({ ...vehForm, reg: v })}
              placeholder="e.g. LEA-2024"
            />
            <Field
              label="Vehicle Make"
              value={vehForm.make}
              onChange={(v) => setVehForm({ ...vehForm, make: v })}
              placeholder="e.g. Toyota"
            />
            <Field
              label="Vehicle Model"
              value={vehForm.model}
              onChange={(v) => setVehForm({ ...vehForm, model: v })}
              placeholder="e.g. Corolla"
            />
            <SelectField
              label="Vehicle Type"
              value={vehForm.type}
              allowEmpty={false}
              onChange={(v) => setVehForm({ ...vehForm, type: v })}
              options={VEHICLE_TYPES}
            />
            {showMeter && (
              <Field
                label="Meter Reading (km)"
                type="number"
                value={vehForm.mileage}
                onChange={(v) => setVehForm({ ...vehForm, mileage: v })}
              />
            )}
            {showNextOil && (
              <Field
                label="Next Oil Change (km)"
                type="number"
                value={vehForm.next}
                onChange={(v) => setVehForm({ ...vehForm, next: v })}
              />
            )}
          </div>
          <button type="submit" className="btn primary full">
            {editingVehicle ? "Update Vehicle" : "Save Vehicle"}
          </button>
        </form>
      </Modal>
    </>
  );
}
