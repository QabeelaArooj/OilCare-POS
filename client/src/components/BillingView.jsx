import { useCallback, useMemo, useState } from "react";
import { BUSINESS_TYPES } from "../config/businessTemplates";
import { dateOf, money, number, paymentStatus } from "../utils/finance";
import { buildCompleteInvoiceText, openWhatsAppInvoice, sendSmsInvoice } from "../utils/invoiceShare";
import { saveInvoiceAsPdf } from "../utils/invoicePdf";
import { printInvoiceDocument } from "../utils/printTemplate";
import { CommonTable, Field, Modal, Search, SelectField, Status } from "./UI";

export function BillingView({
  products,
  setProducts,
  customers,
  setCustomers,
  vehicles,
  setVehicles,
  invoices,
  setInvoices,
  setPayments,
  settings,
  activeUser,
  onLogActivity,
  makeId,
  today,
  flash
}) {
  const opt = settings?.optionalFields || {};
  const cur = settings?.currency || "PKR (Rs.)";
  const businessPreset = BUSINESS_TYPES[settings?.businessType] || BUSINESS_TYPES["Other Business"];

  // Customer search inside invoice
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // Vehicle fields
  const [selectedVehicleReg, setSelectedVehicleReg] = useState("");
  const [vehicleMake, setVehicleMake] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [mileage, setMileage] = useState("");
  const [nextOilChange, setNextOilChange] = useState("");

  // Inline "+ Add New Customer" modal state
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [newCust, setNewCust] = useState({
    name: "",
    phone: "",
    address: "",
    vehReg: "",
    vehMake: "",
    vehModel: "",
    vehType: "Car"
  });

  // Invoice line items
  const [service, setService] = useState(businessPreset.services[0] || "Standard Sale");
  const [itemPick, setItemPick] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("");
  const [itemDiscount, setItemDiscount] = useState("0");
  const [cartItems, setCartItems] = useState([]);

  // Invoice totals & payment
  const [extraDiscount, setExtraDiscount] = useState("0");
  const [paidAmount, setPaidAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [invoiceNotes, setInvoiceNotes] = useState("");

  // Post-sale / Share / Print Modal
  const [activeInvoiceModal, setActiveInvoiceModal] = useState(null);
  const [pdfSaving, setPdfSaving] = useState(false);
  const [smsSending, setSmsSending] = useState(false);
  const [smsStatusMsg, setSmsStatusMsg] = useState("");
  const [historySearch, setHistorySearch] = useState("");

  const getCustomerVehicles = useCallback((cust) => {
    if (!cust) return [];
    return vehicles.filter(
      (v) =>
        (v.customerId && String(v.customerId) === String(cust.id)) ||
        (!v.customerId && v.owner?.toLowerCase() === cust.name?.toLowerCase())
    );
  }, [vehicles]);

  const matchedCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const list = customers.map((c) => ({
      customer: c,
      vehicles: getCustomerVehicles(c)
    }));
    if (!q) return list.slice(0, 12);
    return list
      .filter(({ customer, vehicles: vList }) => {
        const custHit =
          customer.name?.toLowerCase().includes(q) ||
          customer.phone?.toLowerCase().includes(q);
        const vehHit = vList.some((v) => v.reg?.toLowerCase().includes(q));
        return custHit || vehHit;
      })
      .slice(0, 15);
  }, [customers, customerQuery, getCustomerVehicles]);

  const selectedCustomerObj = customers.find((c) => String(c.id) === String(selectedCustomerId));
  const selectedCustomerVehicles = getCustomerVehicles(selectedCustomerObj);

  const selectSavedCustomer = (cust, preselectedVehicle = null) => {
    const vList = getCustomerVehicles(cust);
    const veh = preselectedVehicle || vList[0] || null;
    setSelectedCustomerId(cust.id);
    setCustomerName(cust.name || "");
    setCustomerPhone(cust.phone || "");
    setCustomerQuery(`${cust.name} (${cust.phone})`);
    setCustomerDropdownOpen(false);
    if (veh) {
      setSelectedVehicleReg(veh.reg || "");
      setVehicleMake(veh.make || veh.company || "");
      setVehicleModel(veh.model || "");
      setMileage(veh.mileage ? String(veh.mileage) : "");
      setNextOilChange(veh.next ? String(veh.next) : "");
    } else {
      setSelectedVehicleReg("");
      setVehicleMake("");
      setVehicleModel("");
      setMileage("");
      setNextOilChange("");
    }
  };

  const handleSaveInlineCustomer = (e) => {
    e.preventDefault();
    const name = newCust.name.trim();
    const phone = newCust.phone.trim();
    if (!name || !phone) return flash("Customer name and phone are required.");

    const existing = customers.find((c) => c.phone?.trim() === phone);
    if (existing) {
      selectSavedCustomer(existing);
      setNewCustOpen(false);
      return flash(`Selected existing customer ${existing.name} with this phone.`);
    }

    const custId = makeId("cust");
    const custRecord = {
      id: custId,
      client_id: custId,
      name,
      phone,
      email: "",
      address: newCust.address.trim(),
      notes: ""
    };
    setCustomers((old) => [custRecord, ...old]);

    let createdVeh = null;
    if (opt.vehicleManagement !== false && newCust.vehReg.trim()) {
      const vehId = makeId("veh");
      createdVeh = {
        id: vehId,
        client_id: vehId,
        customerId: custId,
        customer_client_id: custId,
        owner: name,
        reg: newCust.vehReg.trim().toUpperCase(),
        make: newCust.vehMake.trim(),
        company: newCust.vehMake.trim(),
        model: newCust.vehModel.trim(),
        type: newCust.vehType || "Car",
        mileage: 0,
        next: 0
      };
      setVehicles((old) => [createdVeh, ...old]);
    }

    onLogActivity?.({
      activityType: "New Customer",
      recordType: "customer",
      recordId: custId,
      recordNumber: phone,
      amount: 0,
      description: `Added customer ${name} during billing`
    });

    setNewCust({ name: "", phone: "", address: "", vehReg: "", vehMake: "", vehModel: "", vehType: "Car" });
    setNewCustOpen(false);
    selectSavedCustomer(custRecord, createdVeh);
    flash(`Customer ${name} added and selected.`);
  };

  const handleProductSelect = (val) => {
    setItemPick(val);
    const prod = products.find(
      (p) => p.name === val || (opt.barcode && p.barcode && p.barcode === val)
    );
    if (prod) {
      setItemPrice(String(prod.sale ?? 0));
    }
  };

  const addLineItem = () => {
    const prod = products.find((p) => p.name === itemPick);
    const name = prod?.name || itemPick.trim();
    if (!name) return flash("Select or enter a product/service item.");
    const qty = number(itemQty || 1);
    const price = number(itemPrice);
    const disc = number(itemDiscount);
    if (qty <= 0 || price < 0 || disc < 0) return flash("Enter valid quantity, price, and discount.");
    if (prod && number(prod.qty) < qty) {
      return flash(`Not enough stock for ${prod.name} (Available: ${number(prod.qty)}).`);
    }

    const lineTotal = Math.max(0, qty * price - disc);
    setCartItems((old) => [
      ...old,
      {
        lineId: makeId("line"),
        product: name,
        item_name: name,
        product_id: prod?.id ?? null,
        product_client_id: prod?.client_id || String(prod?.id || ""),
        qty,
        quantity: qty,
        price,
        unit_price: price,
        discount: disc,
        unit_cost: number(prod?.buy),
        total: lineTotal,
        total_price: lineTotal
      }
    ]);
    setItemPick("");
    setItemQty("1");
    setItemPrice("");
    setItemDiscount("0");
  };

  // Compute totals (support either cartItems or quick single-line entry if user didn't click Add Line)
  const effectiveItems = useMemo(() => {
    if (cartItems.length > 0) return cartItems;
    if (itemPick.trim() || number(itemPrice) > 0) {
      const prod = products.find((p) => p.name === itemPick);
      const q = Math.max(1, number(itemQty || 1));
      const p = number(itemPrice || prod?.sale || 0);
      const d = number(itemDiscount);
      return [
        {
          product: prod?.name || itemPick.trim() || service,
          item_name: prod?.name || itemPick.trim() || service,
          product_id: prod?.id ?? null,
          product_client_id: prod?.client_id || String(prod?.id || ""),
          qty: q,
          quantity: q,
          price: p,
          unit_price: p,
          discount: d,
          unit_cost: number(prod?.buy),
          total: Math.max(0, q * p - d),
          total_price: Math.max(0, q * p - d)
        }
      ];
    }
    return [];
  }, [cartItems, itemPick, itemQty, itemPrice, itemDiscount, products, service]);

  const subtotal = effectiveItems.reduce((s, i) => s + number(i.qty) * number(i.price), 0);
  const lineDiscounts = effectiveItems.reduce((s, i) => s + number(i.discount), 0);
  const totalDiscount = lineDiscounts + number(extraDiscount);
  const grandTotal = Math.max(0, subtotal - totalDiscount);
  const paidNum = paidAmount === "" ? grandTotal : number(paidAmount);

  const createInvoice = (mode) => {
    if (!customerName.trim() || !customerPhone.trim()) {
      return flash("Customer name and phone number are required.");
    }
    if (effectiveItems.length === 0) {
      return flash("Add at least one product or service item.");
    }
    if (totalDiscount > subtotal) {
      return flash("Total discount cannot exceed subtotal.");
    }
    if (paidNum < 0 || paidNum > grandTotal) {
      return flash("Paid amount must be between 0 and Grand Total.");
    }

    // Stock check for non-draft
    if (mode !== "Draft") {
      for (const line of effectiveItems) {
        if (!line.product_id) continue;
        const prod = products.find((p) => String(p.id) === String(line.product_id));
        if (prod && number(prod.qty) < number(line.qty)) {
          return flash(`Insufficient stock for ${prod.name}.`);
        }
      }
    }

    const id = makeId("INV");
    const status =
      mode === "Draft"
        ? "Draft"
        : activeUser?.permissions?.approveInvoices
          ? "Approved"
          : "Pending Approval";
    const nowTime = new Date().toTimeString().slice(0, 8);
    const invoice = {
      id,
      client_id: id,
      invoice_number: id,
      customerId: selectedCustomerId || null,
      customer: customerName.trim(),
      customer_name: customerName.trim(),
      phone: customerPhone.trim(),
      vehicle: selectedVehicleReg || "-",
      vehicleMake,
      vehicleModel,
      mileage: number(mileage),
      nextOilChange: number(nextOilChange),
      service,
      date: today,
      time: nowTime,
      dateTime: `${today} ${nowTime}`,
      invoice_date: today,
      subtotal,
      discount: totalDiscount,
      tax: 0,
      total: grandTotal,
      total_amount: grandTotal,
      paid: paidNum,
      paid_amount: paidNum,
      paymentMethod,
      payment_method: paymentMethod,
      payment_status: paymentStatus(paidNum, grandTotal),
      status,
      notes: invoiceNotes.trim(),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin",
      items: effectiveItems
    };

    setInvoices((old) => [invoice, ...old]);

    if (paidNum > 0) {
      const paymentId = `${id}:initial-payment`;
      setPayments((old) => [
        {
          id: paymentId,
          client_id: paymentId,
          invoice: id,
          invoice_id: id,
          amount: paidNum,
          method: paymentMethod,
          payment_method: paymentMethod,
          date: today,
          payment_date: today,
          notes: "Initial invoice payment"
        },
        ...old
      ]);
    }

    // Deduct stock & update vehicle mileage if enabled
    if (mode !== "Draft") {
      setProducts((old) =>
        old.map((p) => {
          const usedQty = effectiveItems
            .filter((line) => String(line.product_id) === String(p.id) || line.product === p.name)
            .reduce((s, l) => s + number(l.qty), 0);
          return usedQty > 0
            ? { ...p, qty: Math.max(0, number(p.qty) - usedQty) }
            : p;
        })
      );

      if (selectedVehicleReg && (mileage || nextOilChange)) {
        setVehicles((old) =>
          old.map((v) =>
            v.reg === selectedVehicleReg
              ? {
                  ...v,
                  mileage: mileage ? number(mileage) : v.mileage,
                  next: nextOilChange ? number(nextOilChange) : v.next
                }
              : v
          )
        );
      }

      onLogActivity?.({
        activityType: "New Sale",
        recordType: "invoice",
        recordId: id,
        recordNumber: id,
        amount: grandTotal,
        description: `Sale invoice ${id} for ${customerName.trim()}`
      });
    }

    flash(`${id} saved (${status}).`);
    setSmsStatusMsg("");
    setActiveInvoiceModal(invoice);

    if (mode !== "Draft") {
      setCartItems([]);
      setItemPick("");
      setItemQty("1");
      setItemPrice("");
      setItemDiscount("0");
      setExtraDiscount("0");
      setPaidAmount("");
      setInvoiceNotes("");
    }
  };

  const handleSendSms = async (inv) => {
    setSmsSending(true);
    setSmsStatusMsg("");
    const result = await sendSmsInvoice(inv, settings);
    setSmsSending(false);
    setSmsStatusMsg(result.message || (result.delivered ? "SMS delivered." : "SMS not delivered."));
  };

  const hq = historySearch.trim().toLowerCase();
  const filteredHistory = invoices.filter((inv) =>
    [inv.invoice_number, inv.id, inv.customer, inv.phone, inv.vehicle, inv.status]
      .some((f) => String(f || "").toLowerCase().includes(hq))
  );

  return (
    <>
      <div className="billing-layout">
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>Customer Search & Selection</h3>
              <p>Type name, phone, or vehicle registration to search saved customers</p>
            </div>
            <button
              type="button"
              className="btn light"
              onClick={() => setNewCustOpen(true)}
            >
              + Add New Customer
            </button>
          </div>

          <div className="customer-search-wrap">
            <input
              className="customer-search-input"
              value={customerQuery}
              onFocus={() => setCustomerDropdownOpen(true)}
              onChange={(e) => {
                setCustomerQuery(e.target.value);
                setCustomerDropdownOpen(true);
              }}
              placeholder="Search customer by name, phone, or vehicle reg..."
            />
            {customerDropdownOpen && matchedCustomers.length > 0 && (
              <div className="customer-dropdown-list">
                {matchedCustomers.map(({ customer, vehicles: vList }) => (
                  <button
                    type="button"
                    key={customer.id}
                    className="customer-dropdown-item"
                    onClick={() => selectSavedCustomer(customer)}
                  >
                    <div>
                      <b>{customer.name}</b> · <span>{customer.phone}</span>
                    </div>
                    {vList.length > 0 && (
                      <small>Vehicles: {vList.map((v) => v.reg).join(", ")}</small>
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  className="customer-dropdown-close"
                  onClick={() => setCustomerDropdownOpen(false)}
                >
                  Close Search List
                </button>
              </div>
            )}
          </div>

          <div className="form-grid">
            <Field label="Customer Name *" value={customerName} onChange={setCustomerName} />
            <Field label="Phone Number *" value={customerPhone} onChange={setCustomerPhone} />
            {opt.vehicleManagement !== false && (
              <>
                {selectedCustomerVehicles.length > 0 ? (
                  <SelectField
                    label="Select Customer Vehicle"
                    value={selectedVehicleReg}
                    onChange={(reg) => {
                      setSelectedVehicleReg(reg);
                      const v = selectedCustomerVehicles.find((x) => x.reg === reg);
                      if (v) {
                        setVehicleMake(v.make || v.company || "");
                        setVehicleModel(v.model || "");
                        setMileage(v.mileage ? String(v.mileage) : "");
                        setNextOilChange(v.next ? String(v.next) : "");
                      }
                    }}
                    options={selectedCustomerVehicles.map((v) => ({
                      value: v.reg,
                      label: `${v.reg} · ${[v.make || v.company, v.model].filter(Boolean).join(" ")}`
                    }))}
                  />
                ) : (
                  <Field
                    label="Vehicle Registration"
                    value={selectedVehicleReg}
                    onChange={setSelectedVehicleReg}
                    placeholder="e.g. LEA-2024"
                  />
                )}
              </>
            )}
            {opt.meterReading && (
              <Field
                label="Meter Reading (km)"
                type="number"
                value={mileage}
                onChange={setMileage}
              />
            )}
            {opt.nextOilChange && (
              <Field
                label="Next Oil Change (km)"
                type="number"
                value={nextOilChange}
                onChange={setNextOilChange}
              />
            )}
          </div>

          <h3 className="subheading">Products & Services</h3>
          <div className="form-grid">
            <SelectField
              label="Service / Sale Type"
              value={service}
              allowEmpty={false}
              onChange={setService}
              options={businessPreset.services}
            />
            <label className="field">
              <span>Product / Barcode Search</span>
              <input
                list="biz-products-datalist"
                value={itemPick}
                onChange={(e) => handleProductSelect(e.target.value)}
                placeholder="Type product name or barcode..."
              />
              <datalist id="biz-products-datalist">
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} (Stock: {number(p.qty)} | {money(p.sale, cur)})
                  </option>
                ))}
              </datalist>
            </label>
            <Field label="Quantity" type="number" value={itemQty} onChange={setItemQty} />
            <Field label="Unit Price" type="number" value={itemPrice} onChange={setItemPrice} />
            <Field label="Line Discount" type="number" value={itemDiscount} onChange={setItemDiscount} />
            <div className="field" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn light" onClick={addLineItem}>
                + Add Item to Bill
              </button>
            </div>
          </div>

          {cartItems.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <CommonTable
                headers={["Item", "Qty", "Price", "Discount", "Total", "Remove"]}
                rows={cartItems}
                renderRow={(it) => (
                  <tr key={it.lineId}>
                    <td className="strong">{it.product}</td>
                    <td>{it.qty}</td>
                    <td>{money(it.price, cur)}</td>
                    <td>{money(it.discount, cur)}</td>
                    <td className="strong">{money(it.total, cur)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn danger small"
                        onClick={() => setCartItems((old) => old.filter((x) => x.lineId !== it.lineId))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          <div className="form-grid" style={{ marginTop: 16 }}>
            <Field label="Extra Discount" type="number" value={extraDiscount} onChange={setExtraDiscount} />
            <Field
              label={`Paid Amount (Blank = Full ${money(grandTotal, cur)})`}
              type="number"
              value={paidAmount}
              onChange={setPaidAmount}
              placeholder={String(grandTotal)}
            />
            <SelectField
              label="Payment Method"
              value={paymentMethod}
              allowEmpty={false}
              onChange={setPaymentMethod}
              options={["Cash", "Bank Transfer", "Card", "JazzCash / Easypaisa", "Other"]}
            />
            {opt.extraInvoiceFields && (
              <Field
                label="Additional Invoice Notes"
                value={invoiceNotes}
                onChange={setInvoiceNotes}
                placeholder="Delivery / remarks"
              />
            )}
          </div>
        </section>

        <aside className="total-card">
          <h3>Invoice Summary</h3>
          <div className="total-line">
            <span>Items</span>
            <b>{effectiveItems.length}</b>
          </div>
          <div className="total-line">
            <span>Subtotal</span>
            <b>{money(subtotal, cur)}</b>
          </div>
          <div className="total-line">
            <span>Total Discount</span>
            <b>{money(totalDiscount, cur)}</b>
          </div>
          <div className="total-line grand">
            <span>Grand Total</span>
            <b>{money(grandTotal, cur)}</b>
          </div>
          <div className="total-line">
            <span>Paid</span>
            <b>{money(paidNum, cur)}</b>
          </div>
          <div className="total-line">
            <span>Remaining Balance</span>
            <b>{money(Math.max(0, grandTotal - paidNum), cur)}</b>
          </div>
          <button type="button" className="btn light full" onClick={() => createInvoice("Draft")}>
            Save as Draft
          </button>
          <button type="button" className="btn primary full" onClick={() => createInvoice("Complete")}>
            Complete Sale & Print / Share
          </button>
          <p className="hint">
            After completing a sale, you can immediately Print, Send via WhatsApp, or Send via SMS.
          </p>
        </aside>
      </div>

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h3>Recent Sales Invoices ({filteredHistory.length})</h3>
            <p>Click Print / Share on any invoice to reprint or send via WhatsApp / SMS</p>
          </div>
          <Search value={historySearch} setValue={setHistorySearch} placeholder="Search invoice, customer..." />
        </div>
        <CommonTable
          headers={["Invoice #", "Date", "Customer", "Vehicle", "Total", "Paid", "Status", "Actions"]}
          rows={filteredHistory.slice(0, 50)}
          renderRow={(inv) => (
            <tr key={inv.id}>
              <td className="strong">{inv.invoice_number || inv.id}</td>
              <td>{dateOf(inv.date)}</td>
              <td>
                <div>{inv.customer}</div>
                <div className="muted">{inv.phone}</div>
              </td>
              <td>{inv.vehicle || "-"}</td>
              <td>{money(inv.total, cur)}</td>
              <td>{money(inv.paid, cur)}</td>
              <td><Status value={inv.payment_status || inv.status} /></td>
              <td className="actions">
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => {
                    setSmsStatusMsg("");
                    setActiveInvoiceModal(inv);
                  }}
                >
                  Print / Share
                </button>
              </td>
            </tr>
          )}
        />
      </section>

      {/* Inline + Add New Customer Modal */}
      <Modal
        open={newCustOpen}
        onClose={() => setNewCustOpen(false)}
        title="Add New Customer"
        subtitle="Create customer & vehicle without leaving the Sales Invoice screen."
      >
        <form onSubmit={handleSaveInlineCustomer}>
          <div className="form-grid">
            <Field label="Customer Name *" value={newCust.name} onChange={(v) => setNewCust({ ...newCust, name: v })} />
            <Field label="Phone Number *" value={newCust.phone} onChange={(v) => setNewCust({ ...newCust, phone: v })} />
            <Field label="Address" value={newCust.address} onChange={(v) => setNewCust({ ...newCust, address: v })} />
            {opt.vehicleManagement !== false && (
              <>
                <Field label="Vehicle Registration" value={newCust.vehReg} onChange={(v) => setNewCust({ ...newCust, vehReg: v })} placeholder="e.g. LEA-2024" />
                <Field label="Vehicle Make" value={newCust.vehMake} onChange={(v) => setNewCust({ ...newCust, vehMake: v })} placeholder="Toyota" />
                <Field label="Vehicle Model" value={newCust.vehModel} onChange={(v) => setNewCust({ ...newCust, vehModel: v })} placeholder="Corolla" />
              </>
            )}
          </div>
          <button type="submit" className="btn primary full">
            Save & Select Customer
          </button>
        </form>
      </Modal>

      {/* Post-Sale Print / WhatsApp / SMS Modal */}
      <Modal
        open={Boolean(activeInvoiceModal)}
        onClose={() => setActiveInvoiceModal(null)}
        wide
        title={`Invoice Ready: ${activeInvoiceModal?.invoice_number || activeInvoiceModal?.id || ""}`}
        subtitle="Print or send the complete digital bill directly to the customer."
      >
        {activeInvoiceModal && (
          <div>
            <pre className="invoice-text-preview">
              {buildCompleteInvoiceText(activeInvoiceModal, settings)}
            </pre>

            <div className="actions" style={{ marginTop: 14, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn primary"
                onClick={async () => {
                  const res = await printInvoiceDocument(activeInvoiceModal, settings);
                  if (res?.message) flash(res.message);
                }}
              >
                Print Invoice
              </button>
              <button
                type="button"
                className="btn light"
                disabled={pdfSaving}
                onClick={async () => {
                  setPdfSaving(true);
                  try {
                    const res = await saveInvoiceAsPdf(activeInvoiceModal, settings);
                    flash(`Saved ${res.filename} (${res.pageCount} page${res.pageCount > 1 ? "s" : ""}).`);
                  } catch (err) {
                    flash(`Failed to save PDF: ${err?.message || "Unknown error"}`);
                  } finally {
                    setPdfSaving(false);
                  }
                }}
              >
                {pdfSaving ? "Saving PDF..." : "Save as PDF"}
              </button>
              <button
                type="button"
                className="btn success"
                onClick={() => {
                  openWhatsAppInvoice(activeInvoiceModal, settings);
                  flash("Opened WhatsApp with complete invoice details.");
                }}
              >
                Send WhatsApp
              </button>
              <button
                type="button"
                className="btn light"
                disabled={smsSending}
                onClick={() => handleSendSms(activeInvoiceModal)}
              >
                {smsSending ? "Sending SMS..." : "Send SMS"}
              </button>
              <button
                type="button"
                className="btn outline"
                onClick={() => {
                  navigator.clipboard?.writeText(buildCompleteInvoiceText(activeInvoiceModal, settings));
                  flash("Invoice message copied to clipboard.");
                }}
              >
                Copy Text
              </button>
            </div>

            {smsStatusMsg && (
              <div className="notice" style={{ marginTop: 12 }}>
                {smsStatusMsg}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
