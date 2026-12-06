import { useCallback, useMemo, useState } from "react";
import { BUSINESS_TYPES } from "../config/businessTemplates";
import { dateOf, money, number, paymentStatus } from "../utils/finance";
import {
  API_BASE,
  buildCompleteInvoiceText,
  getAuthHeaders,
  openWhatsAppInvoice,
  sendSmsInvoice
} from "../utils/invoiceShare";
import { saveInvoiceAsPdf } from "../utils/pdfExport";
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
  canDelete,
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

  // Optional "+ Add Previous Bill" collapsible section inside New Bill
  const [prevBillOpen, setPrevBillOpen] = useState(false);
  const [prevBillForm, setPrevBillForm] = useState({
    invoiceNumber: "",
    date: today,
    vehicle: "",
    description: "",
    qty: "1",
    unitPrice: "",
    total: "",
    paid: "0",
    notes: ""
  });
  const [addedPrevBillsThisSession, setAddedPrevBillsThisSession] = useState([]);

  // Invoice line items & editing state
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [service, setService] = useState(businessPreset.services[0] || "Standard Sale");
  const [itemPick, setItemPick] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("");
  const [itemDiscount, setItemDiscount] = useState("0");
  const [cartItems, setCartItems] = useState([]);

  // Payment mode: Cash / Credit / Partial Payment
  const [saleMode, setSaleMode] = useState("Cash");
  const [extraDiscount, setExtraDiscount] = useState("0");
  const [paidAmount, setPaidAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [invoiceNotes, setInvoiceNotes] = useState("");

  // Post-sale / Share / Print / View / Delete Modals
  const [activeInvoiceModal, setActiveInvoiceModal] = useState(null);
  const [viewInvoiceModal, setViewInvoiceModal] = useState(null);
  const [deleteConfirmInv, setDeleteConfirmInv] = useState(null);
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
      setPrevBillForm((f) => ({ ...f, vehicle: veh.reg || "" }));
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

  // Save Previous Bill directly into Customer & Vehicle history (without deducting stock or changing current new bill)
  const handleSavePreviousBill = () => {
    if (!customerName.trim()) {
      return flash("Select or enter a customer before adding a previous bill.");
    }
    const prevQty = Math.max(1, number(prevBillForm.qty || 1));
    const prevUnitPrice = number(prevBillForm.unitPrice);
    const computedTotal =
      prevBillForm.total !== ""
        ? number(prevBillForm.total)
        : prevQty * prevUnitPrice;
    const prevPaid = number(prevBillForm.paid || 0);

    if (computedTotal <= 0) {
      return flash("Enter a valid Previous Bill Total (or Quantity & Unit Price).");
    }
    if (prevPaid < 0 || prevPaid > computedTotal) {
      return flash("Previously Paid Amount must be between 0 and Previous Bill Total.");
    }

    const billNo = prevBillForm.invoiceNumber.trim() || makeId("PREV-INV");
    const dup = invoices.find(
      (i) =>
        String(i.invoice_number || "").toLowerCase() === billNo.toLowerCase() &&
        String(i.customer || "").toLowerCase() === customerName.trim().toLowerCase()
    );
    if (dup) {
      return flash(`Previous bill # "${billNo}" already exists for ${customerName}.`);
    }

    const id = makeId("HIST-INV");
    const histRecord = {
      id,
      client_id: id,
      invoice_number: billNo,
      customerId: selectedCustomerId || null,
      customer: customerName.trim(),
      customer_name: customerName.trim(),
      phone: customerPhone.trim(),
      vehicle: (prevBillForm.vehicle || selectedVehicleReg || "-").trim(),
      vehicleMake,
      vehicleModel,
      service: prevBillForm.description.trim() || "Previous Bill",
      date: prevBillForm.date || today,
      dateTime: `${prevBillForm.date || today} (Historical)`,
      invoice_date: prevBillForm.date || today,
      subtotal: computedTotal,
      discount: 0,
      tax: 0,
      total: computedTotal,
      total_amount: computedTotal,
      paid: prevPaid,
      paid_amount: prevPaid,
      paymentMethod: "Cash",
      payment_method: "Cash",
      payment_status: paymentStatus(prevPaid, computedTotal),
      saleType: prevPaid <= 0 ? "Credit" : prevPaid < computedTotal ? "Partial" : "Cash",
      status: "Approved",
      isHistorical: true,
      is_historical: true,
      notes: prevBillForm.notes.trim(),
      createdById: activeUser?.id,
      createdByName: activeUser?.name || "Admin",
      items: [
        {
          product: prevBillForm.description.trim() || "Previous Bill Items",
          item_name: prevBillForm.description.trim() || "Previous Bill Items",
          qty: prevQty,
          quantity: prevQty,
          price: prevUnitPrice > 0 ? prevUnitPrice : computedTotal / prevQty,
          unit_price: prevUnitPrice > 0 ? prevUnitPrice : computedTotal / prevQty,
          discount: 0,
          unit_cost: 0,
          total: computedTotal,
          total_price: computedTotal
        }
      ]
    };

    setInvoices((old) => [histRecord, ...old]);
    setAddedPrevBillsThisSession((old) => [histRecord, ...old]);
    onLogActivity?.({
      activityType: "Previous Bill Added",
      recordType: "invoice",
      recordId: id,
      recordNumber: billNo,
      amount: computedTotal,
      description: `Imported historical bill ${billNo} for ${customerName.trim()} (Bal: ${money(computedTotal - prevPaid, cur)})`
    });

    setPrevBillForm({
      invoiceNumber: "",
      date: today,
      vehicle: selectedVehicleReg || "",
      description: "",
      qty: "1",
      unitPrice: "",
      total: "",
      paid: "0",
      notes: ""
    });
    flash(`Previous bill ${billNo} saved to ${customerName}'s history without deducting current stock.`);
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
    if (!editingInvoice && prod && number(prod.qty) < qty) {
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

  const paidNum = useMemo(() => {
    if (saleMode === "Credit") return 0;
    if (saleMode === "Cash" && paidAmount === "") return grandTotal;
    return paidAmount === "" ? grandTotal : number(paidAmount);
  }, [saleMode, paidAmount, grandTotal]);

  const startEditInvoice = (inv) => {
    setEditingInvoice(inv);
    setSelectedCustomerId(inv.customerId || "");
    setCustomerName(inv.customer || "");
    setCustomerPhone(inv.phone || "");
    setCustomerQuery(inv.customer ? `${inv.customer} (${inv.phone || ""})` : "");
    setSelectedVehicleReg(inv.vehicle && inv.vehicle !== "-" ? inv.vehicle : "");
    setVehicleMake(inv.vehicleMake || "");
    setVehicleModel(inv.vehicleModel || "");
    setMileage(inv.mileage ? String(inv.mileage) : "");
    setNextOilChange(inv.nextOilChange ? String(inv.nextOilChange) : "");
    setService(inv.service || businessPreset.services[0] || "Standard Sale");
    setCartItems((inv.items || []).map((it, idx) => ({ ...it, lineId: it.lineId || `edit-${idx}` })));
    const lineDisc = (inv.items || []).reduce((s, i) => s + number(i.discount), 0);
    setExtraDiscount(String(Math.max(0, number(inv.discount) - lineDisc)));
    const p = number(inv.paid);
    const t = number(inv.total);
    setSaleMode(p <= 0 ? "Credit" : p < t ? "Partial Payment" : "Cash");
    setPaidAmount(String(p));
    setPaymentMethod(inv.paymentMethod || "Cash");
    setInvoiceNotes(inv.notes || "");
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  const cancelEditInvoice = () => {
    setEditingInvoice(null);
    setCartItems([]);
    setExtraDiscount("0");
    setPaidAmount("");
    setSaleMode("Cash");
    setInvoiceNotes("");
  };

  const createOrUpdateInvoice = (mode) => {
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

    // Stock delta check for non-draft & non-historical invoices
    const isHistEdit = Boolean(editingInvoice?.isHistorical || editingInvoice?.is_historical);
    if (mode !== "Draft" && !isHistEdit) {
      for (const line of effectiveItems) {
        if (!line.product_id) continue;
        const prod = products.find((p) => String(p.id) === String(line.product_id));
        const prevUsed = editingInvoice && editingInvoice.status !== "Draft"
          ? (editingInvoice.items || [])
              .filter((ol) => String(ol.product_id) === String(line.product_id) || ol.product === line.product)
              .reduce((s, l) => s + number(l.qty), 0)
          : 0;
        if (prod && number(prod.qty) + prevUsed < number(line.qty)) {
          return flash(`Insufficient stock for ${prod.name}.`);
        }
      }
    }

    if (editingInvoice) {
      const updatedInv = {
        ...editingInvoice,
        customerId: selectedCustomerId || editingInvoice.customerId || null,
        customer: customerName.trim(),
        customer_name: customerName.trim(),
        phone: customerPhone.trim(),
        vehicle: selectedVehicleReg || "-",
        vehicleMake,
        vehicleModel,
        mileage: number(mileage),
        nextOilChange: number(nextOilChange),
        service,
        subtotal,
        discount: totalDiscount,
        total: grandTotal,
        total_amount: grandTotal,
        paid: paidNum,
        paid_amount: paidNum,
        paymentMethod,
        payment_method: paymentMethod,
        payment_status: paymentStatus(paidNum, grandTotal),
        saleType: paidNum <= 0 ? "Credit" : paidNum < grandTotal ? "Partial" : "Cash",
        notes: invoiceNotes.trim(),
        items: effectiveItems
      };

      // Reconcile stock if non-historical & non-draft
      if (!isHistEdit && editingInvoice.status !== "Draft") {
        setProducts((old) =>
          old.map((p) => {
            const oldUsed = (editingInvoice.items || [])
              .filter((ol) => String(ol.product_id) === String(p.id) || ol.product === p.name)
              .reduce((s, l) => s + number(l.qty), 0);
            const newUsed = effectiveItems
              .filter((nl) => String(nl.product_id) === String(p.id) || nl.product === p.name)
              .reduce((s, l) => s + number(l.qty), 0);
            const delta = oldUsed - newUsed;
            return delta !== 0 ? { ...p, qty: Math.max(0, number(p.qty) + delta) } : p;
          })
        );
      }

      setInvoices((old) => old.map((x) => (x.id === editingInvoice.id ? updatedInv : x)));
      // Update initial payment record if present
      const initPayId = `${editingInvoice.id}:initial-payment`;
      setPayments((old) => {
        const exists = old.some((p) => p.id === initPayId);
        if (exists) {
          return paidNum > 0
            ? old.map((p) => (p.id === initPayId ? { ...p, amount: paidNum, method: paymentMethod, payment_method: paymentMethod } : p))
            : old.filter((p) => p.id !== initPayId);
        }
        return old;
      });

      setEditingInvoice(null);
      setCartItems([]);
      setExtraDiscount("0");
      setPaidAmount("");
      setSaleMode("Cash");
      setInvoiceNotes("");
      setActiveInvoiceModal(updatedInv);
      flash(`Invoice ${updatedInv.invoice_number || updatedInv.id} updated.`);
      return;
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
      saleType: paidNum <= 0 ? "Credit" : paidNum < grandTotal ? "Partial" : "Cash",
      status,
      isHistorical: false,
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
        description: `Sale invoice ${id} for ${customerName.trim()} (${paymentStatus(paidNum, grandTotal)})`
      });
    }

    flash(`${id} saved (${status}).`);
    setSmsStatusMsg("");
    setActiveInvoiceModal(invoice);
    setAddedPrevBillsThisSession([]);

    if (mode !== "Draft") {
      setCartItems([]);
      setItemPick("");
      setItemQty("1");
      setItemPrice("");
      setItemDiscount("0");
      setExtraDiscount("0");
      setPaidAmount("");
      setSaleMode("Cash");
      setInvoiceNotes("");
    }
  };

  const confirmDeleteInvoice = async () => {
    const inv = deleteConfirmInv;
    if (!inv) return;

    // Restore stock only for non-draft & non-historical invoices
    const isHist = Boolean(inv.isHistorical || inv.is_historical);
    if (!isHist && inv.status !== "Draft" && inv.status !== "Rejected") {
      setProducts((old) =>
        old.map((p) => {
          const usedQty = (inv.items || [])
            .filter((line) => String(line.product_id) === String(p.id) || line.product === p.name)
            .reduce((s, l) => s + number(l.qty), 0);
          return usedQty > 0 ? { ...p, qty: number(p.qty) + usedQty } : p;
        })
      );
    }

    setInvoices((old) => old.filter((x) => x.id !== inv.id));
    setPayments((old) => old.filter((p) => String(p.invoice || p.invoice_id) !== String(inv.id)));

    if (navigator.onLine) {
      fetch(`${API_BASE}/api/invoices/${encodeURIComponent(inv.client_id || inv.id)}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      }).catch(() => {});
    }

    setDeleteConfirmInv(null);
    flash(`Invoice ${inv.invoice_number || inv.id} deleted.`);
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
    [inv.invoice_number, inv.id, inv.customer, inv.phone, inv.vehicle, inv.status, inv.payment_status]
      .some((f) => String(f || "").toLowerCase().includes(hq))
  );

  return (
    <>
      <div className="billing-layout">
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>{editingInvoice ? `Edit Invoice: ${editingInvoice.invoice_number || editingInvoice.id}` : "Customer Search & Selection"}</h3>
              <p>Type name, phone, or vehicle registration to search saved customers</p>
            </div>
            <div className="actions">
              {editingInvoice && (
                <button type="button" className="btn outline small" onClick={cancelEditInvoice}>
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                className="btn light"
                onClick={() => setNewCustOpen(true)}
              >
                + Add New Customer
              </button>
            </div>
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
                      <b>{customer.name}</b> ┬╖ <span>{customer.phone}</span>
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
                      label: `${v.reg} ┬╖ ${[v.make || v.company, v.model].filter(Boolean).join(" ")}`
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

          {/* Optional + Add Previous Bill inside New Bill (skip or add 1+ historical bills) */}
          {!editingInvoice && (
            <div className="subpanel" style={{ marginTop: 12, marginBottom: 14 }}>
              <div className="panel-head" style={{ marginBottom: prevBillOpen ? 10 : 0 }}>
                <div>
                  <h4>Optional: Previous Customer / Vehicle Bills</h4>
                  <p className="muted">Add old unpaid or settled bills for this customer without affecting current stock or new bill totals.</p>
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
                      label="Previous Invoice / Bill #"
                      value={prevBillForm.invoiceNumber}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, invoiceNumber: v })}
                      placeholder="e.g. OLD-1042"
                    />
                    <Field
                      label="Previous Bill Date *"
                      type="date"
                      value={prevBillForm.date}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, date: v })}
                    />
                    <Field
                      label="Customer (Linked)"
                      value={customerName || "Enter customer above"}
                      onChange={() => {}}
                      disabled
                    />
                    {opt.vehicleManagement !== false && (
                      <Field
                        label="Vehicle Details (Optional)"
                        value={prevBillForm.vehicle || selectedVehicleReg}
                        onChange={(v) => setPrevBillForm({ ...prevBillForm, vehicle: v })}
                        placeholder="Registration / Make"
                      />
                    )}
                    <Field
                      label="Previous Products / Services Description *"
                      value={prevBillForm.description}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, description: v })}
                      placeholder="e.g. Oil Change & Filter (Old Ledger)"
                    />
                    <Field
                      label="Quantity"
                      type="number"
                      value={prevBillForm.qty}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, qty: v })}
                    />
                    <Field
                      label="Unit Price"
                      type="number"
                      value={prevBillForm.unitPrice}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, unitPrice: v })}
                    />
                    <Field
                      label="Previous Bill Total *"
                      type="number"
                      value={
                        prevBillForm.total !== ""
                          ? prevBillForm.total
                          : prevBillForm.unitPrice
                            ? String(Math.max(1, number(prevBillForm.qty || 1)) * number(prevBillForm.unitPrice))
                            : ""
                      }
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, total: v })}
                    />
                    <Field
                      label="Previously Paid Amount"
                      type="number"
                      value={prevBillForm.paid}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, paid: v })}
                    />
                    <Field
                      label="Remaining Balance"
                      value={money(
                        Math.max(
                          0,
                          (prevBillForm.total !== ""
                            ? number(prevBillForm.total)
                            : Math.max(1, number(prevBillForm.qty || 1)) * number(prevBillForm.unitPrice)) -
                            number(prevBillForm.paid || 0)
                        ),
                        cur
                      )}
                      onChange={() => {}}
                      disabled
                    />
                    <Field
                      label="Notes"
                      value={prevBillForm.notes}
                      onChange={(v) => setPrevBillForm({ ...prevBillForm, notes: v })}
                      placeholder="Historical ledger remarks"
                    />
                  </div>
                  <div className="actions">
                    <button type="button" className="btn primary small" onClick={handleSavePreviousBill}>
                      Save Previous Bill to History
                    </button>
                    <button type="button" className="btn outline small" onClick={() => setPrevBillOpen(false)}>
                      Skip & Continue New Bill
                    </button>
                  </div>
                  {addedPrevBillsThisSession.length > 0 && (
                    <div className="notice" style={{ marginTop: 10, marginBottom: 0 }}>
                      Saved {addedPrevBillsThisSession.length} previous bill(s) for {customerName}:{" "}
                      {addedPrevBillsThisSession.map((b) => b.invoice_number).join(", ")}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <h3 className="subheading">Products & Services (Current Bill)</h3>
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
                        ├ù
                      </button>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          <div className="form-grid" style={{ marginTop: 16 }}>
            <SelectField
              label="Payment Mode"
              value={saleMode}
              allowEmpty={false}
              onChange={(m) => {
                setSaleMode(m);
                if (m === "Cash") setPaidAmount(String(grandTotal));
                else if (m === "Credit") setPaidAmount("0");
                else setPaidAmount("");
              }}
              options={["Cash", "Credit", "Partial Payment"]}
            />
            <Field label="Extra Discount" type="number" value={extraDiscount} onChange={setExtraDiscount} />
            <Field
              label={`Paid Amount (${paymentStatus(paidNum, grandTotal)})`}
              type="number"
              value={saleMode === "Credit" ? "0" : paidAmount}
              disabled={saleMode === "Credit"}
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
            <span>Paid ({paymentStatus(paidNum, grandTotal)})</span>
            <b>{money(paidNum, cur)}</b>
          </div>
          <div className="total-line">
            <span>Remaining Balance</span>
            <b>{money(Math.max(0, grandTotal - paidNum), cur)}</b>
          </div>
          {!editingInvoice && (
            <button type="button" className="btn light full" onClick={() => createOrUpdateInvoice("Draft")}>
              Save as Draft
            </button>
          )}
          <button type="button" className="btn primary full" onClick={() => createOrUpdateInvoice("Complete")}>
            {editingInvoice ? "Save Invoice Changes" : "Complete Sale & Print / PDF"}
          </button>
          <p className="hint">
            After saving, you can Print, Save as PDF, Send WhatsApp, or Send SMS.
          </p>
        </aside>
      </div>

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h3>Sales & Previous Bills History ({filteredHistory.length})</h3>
            <p>View, Print, Save as PDF, Share, Edit, or Delete invoices</p>
          </div>
          <Search value={historySearch} setValue={setHistorySearch} placeholder="Search invoice, customer..." />
        </div>
        <CommonTable
          headers={["Invoice #", "Type", "Date", "Customer", "Total", "Paid", "Balance", "Status", "Actions"]}
          rows={filteredHistory.slice(0, 60)}
          renderRow={(inv) => {
            const tot = number(inv.total ?? inv.total_amount);
            const pd = number(inv.paid ?? inv.paid_amount);
            const bal = Math.max(0, tot - pd);
            const isHist = Boolean(inv.isHistorical || inv.is_historical);
            return (
              <tr key={inv.id}>
                <td className="strong">{inv.invoice_number || inv.id}</td>
                <td>
                  <span className={`pill ${isHist ? "hist-pill" : ""}`}>
                    {isHist ? "Previous Bill" : "Current Sale"}
                  </span>
                </td>
                <td>{dateOf(inv.date)}</td>
                <td>
                  <div>{inv.customer}</div>
                  <div className="muted">{inv.phone} {inv.vehicle && inv.vehicle !== "-" ? `┬╖ ${inv.vehicle}` : ""}</div>
                </td>
                <td>{money(tot, cur)}</td>
                <td>{money(pd, cur)}</td>
                <td className="strong">{money(bal, cur)}</td>
                <td><Status value={inv.payment_status || paymentStatus(pd, tot)} /></td>
                <td className="actions">
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => setViewInvoiceModal(inv)}
                  >
                    View
                  </button>
                  <button
                    type="button"
                    className="btn light small"
                    onClick={() => {
                      setSmsStatusMsg("");
                      setActiveInvoiceModal(inv);
                    }}
                  >
                    Print / PDF / Share
                  </button>
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => startEditInvoice(inv)}
                  >
                    Edit
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn danger small"
                      onClick={() => setDeleteConfirmInv(inv)}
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

      {/* View Invoice Details Modal */}
      <Modal
        open={Boolean(viewInvoiceModal)}
        onClose={() => setViewInvoiceModal(null)}
        wide
        title={`Invoice Details: ${viewInvoiceModal?.invoice_number || viewInvoiceModal?.id || ""}`}
        subtitle={`${viewInvoiceModal?.isHistorical ? "Historical Previous Bill" : "Sales Invoice"} ┬╖ ${dateOf(viewInvoiceModal?.date)}`}
      >
        {viewInvoiceModal && (
          <div>
            <div className="report-list" style={{ marginBottom: 12 }}>
              <div><span>Customer</span><b>{viewInvoiceModal.customer} ({viewInvoiceModal.phone || "-"})</b></div>
              <div><span>Vehicle</span><b>{viewInvoiceModal.vehicle || "-"}</b></div>
              <div><span>Payment Status</span><b>{viewInvoiceModal.payment_status || paymentStatus(viewInvoiceModal.paid, viewInvoiceModal.total)} ({viewInvoiceModal.paymentMethod || "Cash"})</b></div>
              <div><span>Total / Paid / Balance</span><b>{money(viewInvoiceModal.total, cur)} / {money(viewInvoiceModal.paid, cur)} / {money(Math.max(0, number(viewInvoiceModal.total) - number(viewInvoiceModal.paid)), cur)}</b></div>
            </div>
            <CommonTable
              headers={["Item", "Qty", "Price", "Discount", "Total"]}
              rows={viewInvoiceModal.items || []}
              renderRow={(it, idx) => (
                <tr key={idx}>
                  <td className="strong">{it.product || it.item_name}</td>
                  <td>{it.qty}</td>
                  <td>{money(it.price, cur)}</td>
                  <td>{money(it.discount || 0, cur)}</td>
                  <td className="strong">{money(it.total, cur)}</td>
                </tr>
              )}
            />
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteConfirmInv)}
        onClose={() => setDeleteConfirmInv(null)}
        title="Delete Invoice?"
        subtitle={`Are you sure you want to delete ${deleteConfirmInv?.invoice_number || deleteConfirmInv?.id}? ${deleteConfirmInv?.isHistorical ? "This historical bill will be removed from customer balance." : "Stock deducted by this invoice will be restored."}`}
      >
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn outline" onClick={() => setDeleteConfirmInv(null)}>
            Cancel
          </button>
          <button type="button" className="btn danger" onClick={confirmDeleteInvoice}>
            Confirm Delete
          </button>
        </div>
      </Modal>

      {/* Post-Sale Print / Save as PDF / WhatsApp / SMS Modal */}
      <Modal
        open={Boolean(activeInvoiceModal)}
        onClose={() => setActiveInvoiceModal(null)}
        wide
        title={`Invoice Ready: ${activeInvoiceModal?.invoice_number || activeInvoiceModal?.id || ""}`}
        subtitle="Print, save as PDF, or send the complete digital bill directly to the customer."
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
                className="btn primary"
                style={{ background: "#0f766e" }}
                onClick={() => {
                  saveInvoiceAsPdf(activeInvoiceModal, settings);
                  flash(`Saved Invoice-${activeInvoiceModal.invoice_number || activeInvoiceModal.id}.pdf`);
                }}
              >
                Save as PDF
              </button>
              <button
                type="button"
                className="btn success"
                onClick={() => {
                  openWhatsAppInvoice(activeInvoiceModal, settings);
                  flash("Opened WhatsApp with complete invoice details.");
                }}
              >
                WhatsApp
              </button>
              <button
                type="button"
                className="btn light"
                disabled={smsSending}
                onClick={() => handleSendSms(activeInvoiceModal)}
              >
                {smsSending ? "Sending SMS..." : "SMS"}
              </button>
              <button
                type="button"
                className="btn outline"
                onClick={() => {
                  navigator.clipboard?.writeText(buildCompleteInvoiceText(activeInvoiceModal, settings));
                  flash("Invoice message copied to clipboard.");
                }}
              >
                Copy Invoice Text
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
