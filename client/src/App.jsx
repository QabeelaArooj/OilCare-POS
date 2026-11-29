import { useEffect, useMemo, useState } from "react";
import "./App.css";
import { useOfflineCollection } from "./useOfflineCollection";
// =====================================
// HELPERS
// =====================================
const money = (n) =>
  `Rs. ${Number(n || 0).toLocaleString("en-PK", {
    maximumFractionDigits: 2
  })}`;
const getToday = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
};
const today = getToday();
const makeId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const number = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const paymentStatus = (paid, total) => {
  if (number(paid) <= 0) return "Unpaid";
  if (number(paid) >= number(total)) return "Paid";
  return "Partial";
};
const methodType = (method) => {
  const value = String(method || "Cash").toLowerCase();
  if (value.includes("bank") || value.includes("transfer")) return "bank";
  if (value.includes("card")) return "card";
  return "cash";
};
const dateOf = (value) => {
  if (!value) return "";
  return String(value).slice(0, 10);
};
const isInPeriod = (value, period) => {
  const date = dateOf(value);
  if (!date) return false;
  const current = getToday();
  if (period === "Daily") return date === current;
  if (period === "Monthly") return date.slice(0, 7) === current.slice(0, 7);
  if (period === "Yearly") return date.slice(0, 4) === current.slice(0, 4);
  return true;
};
const initialProducts = [];
const initialCustomers = [];
const initialVehicles = [];
const initialInvoices = [];
const initialUsers = [
  {
    id: 1,
    name: "Shop Admin",
    email: "fstautocare@gmail.com",
    role: "Admin",
    status: "Active"
  },
  {
    id: 2,
    name: "Partner 1",
    email: "",
    role: "Partner",
    status: "Active"
  }
];
const navGroups = [
  {
    heading: "WORKSPACE",
    items: [
      "Dashboard",
      "Sales / Billing",
      "Purchases",
      "Stock / Inventory"
    ]
  },
  {
    heading: "MANAGEMENT",
    items: [
      "Customers",
      "Vehicles",
      "Suppliers",
      "Accounts",
      "Expenses"
    ]
  },
  {
    heading: "INSIGHTS",
    items: [
      "Reports",
      "Users & Approvals",
      "Settings"
    ]
  }
];
// =====================================
// MAIN APP
// =====================================
function App() {
  const [page, setPage] = useState("Dashboard");
// =====================================
// ADMIN PIN LOCK
// =====================================
const [savedPin, setSavedPin] = useState(
  () => localStorage.getItem("oilcare_admin_pin") || ""
);
const [isUnlocked, setIsUnlocked] = useState(false);
const [pinInput, setPinInput] = useState("");
const [confirmPin, setConfirmPin] = useState("");
const [pinError, setPinError] = useState("");
const [menuOpen, setMenuOpen] = useState(false);
const [menuAnchor, setMenuAnchor] = useState("sidebar");
const [profileOpen, setProfileOpen] = useState(false);
const [changePinOpen, setChangePinOpen] = useState(false);
const [currentPinInput, setCurrentPinInput] = useState("");
const [newPinInput, setNewPinInput] = useState("");
const [confirmNewPinInput, setConfirmNewPinInput] = useState("");
  const [products, setProducts, productsLoaded] =
    useOfflineCollection("products", initialProducts);
  const [customers, setCustomers, customersLoaded] =
    useOfflineCollection("customers", initialCustomers);
  const [vehicles, setVehicles, vehiclesLoaded] =
    useOfflineCollection("vehicles", initialVehicles);
  const [suppliers, setSuppliers, suppliersLoaded] =
    useOfflineCollection("suppliers", []);
  const [purchases, setPurchases, purchasesLoaded] =
    useOfflineCollection("purchases", []);
  const [expenses, setExpenses, expensesLoaded] =
    useOfflineCollection("expenses", []);
  const [invoices, setInvoices, invoicesLoaded] =
    useOfflineCollection("invoices", initialInvoices);
  const [payments, setPayments, paymentsLoaded] =
    useOfflineCollection("payments", []);
  const [supplierPayments, setSupplierPayments, supplierPaymentsLoaded] =
    useOfflineCollection("supplierPayments", []);
  const [users, setUsers, usersLoaded] =
    useOfflineCollection("users", initialUsers);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({});
  const [reportPeriod, setReportPeriod] = useState("Monthly");
  const [bill, setBill] = useState({
    customer: "",
    phone: "",
    vehicle: "",
    service: "Oil Change",
    product: "",
    qty: 1,
    price: 0,
    discount: 0,
    paid: 0,
    mileage: "",
    paymentMethod: "Cash"
  });
  const allLoaded =
    productsLoaded &&
    customersLoaded &&
    vehiclesLoaded &&
    suppliersLoaded &&
    purchasesLoaded &&
    expensesLoaded &&
    invoicesLoaded &&
    paymentsLoaded &&
    supplierPaymentsLoaded &&
    usersLoaded;
  // =====================================
  // OFFLINE DATA SYNC
  // =====================================
  useEffect(() => {
    if (!allLoaded) return;
    let syncing = false;
    const syncAllData = async () => {
      if (!navigator.onLine || syncing) return;
      syncing = true;
      try {
        // Invalid old product values are normalized before sync.
        const safeProducts = products.map((p) => ({
          ...p,
          qty: Math.max(0, number(p.qty)),
          buy: Math.max(0, number(p.buy)),
          sale: Math.max(0, number(p.sale)),
          min: Math.max(0, number(p.min))
        }));
        const response = await fetch(
          "http://localhost:5000/api/sync/all",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              customers,
              products: safeProducts,
              suppliers,
              expenses,
              vehicles,
              purchases,
              invoices,
              payments,
              supplierPayments
            })
          }
        );
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Sync failed");
        }
        console.log(
          "OilCare central sync successful:",
          result.counts
        );
      } catch (error) {
        console.log(
          "Offline data is safe. Cloud sync pending:",
          error.message
        );
      } finally {
        syncing = false;
      }
    };
    syncAllData();
    window.addEventListener("online", syncAllData);
    return () => {
      window.removeEventListener("online", syncAllData);
    };
  }, [
    allLoaded,
    customers,
    products,
    suppliers,
    expenses,
    vehicles,
    purchases,
    invoices,
    payments,
    supplierPayments
  ]);
  // =====================================
  // FINANCIAL CALCULATIONS
  // =====================================
  const totalSales = invoices
    .filter((i) => i.status !== "Draft" && i.status !== "Rejected")
    .reduce((sum, i) => sum + number(i.total), 0);
  const totalPaid = invoices
    .reduce((sum, i) => sum + number(i.paid), 0);
  const stockValue = products.reduce(
    (sum, p) =>
      sum + number(p.qty) * number(p.buy),
    0
  );
  const lowStock = products.filter(
    (p) => number(p.qty) <= number(p.min)
  ).length;
  const purchaseTotal = purchases.reduce(
    (sum, p) =>
      sum + number(p.qty) * number(p.cost),
    0
  );
  const totalReceivable = Math.max(0, totalSales - totalPaid);
  const totalPayable = purchases.reduce(
    (sum, p) => {
      const total = number(p.total_amount) ||
        number(p.qty) * number(p.cost);
      return sum + Math.max(0, total - number(p.paid));
    },
    0
  );
  const expenseTotal = expenses.reduce(
    (sum, e) => sum + number(e.amount),
    0
  );
  // Customer payment totals by invoice.
  const invoicePaymentTotals = (invoiceId) =>
    payments
      .filter((p) => String(p.invoice) === String(invoiceId))
      .reduce((sum, p) => sum + number(p.amount), 0);
  // Old invoices without payment history are treated as legacy cash receipts.
  const customerCashFlows = (() => {
    const flows = [];
    payments.forEach((p) => {
      flows.push({
        amount: number(p.amount),
        method: p.method || p.payment_method || "Cash",
        date: p.date || p.payment_date
      });
    });
    invoices.forEach((inv) => {
      const recorded = invoicePaymentTotals(inv.id);
      const legacy = Math.max(0, number(inv.paid) - recorded);
      if (legacy > 0) {
        flows.push({
          amount: legacy,
          method: "Cash",
          date: inv.date || inv.invoice_date
        });
      }
    });
    return flows;
  })();
  // Supplier payments include initial purchase payments and later settlements.
  const supplierCashFlows = (() => {
    const flows = [];
    purchases.forEach((p) => {
      const history = supplierPayments
        .filter((sp) =>
          String(sp.purchase) === String(p.id) ||
          String(sp.purchase_id) === String(p.id)
        )
        .reduce((sum, sp) => sum + number(sp.amount), 0);
      const initial = p.initial_paid !== undefined
        ? number(p.initial_paid)
        : p.initial_paid_amount !== undefined
          ? number(p.initial_paid_amount)
          : Math.max(0, number(p.paid) - history);
      if (initial > 0) {
        flows.push({
          amount: initial,
          method: p.payment_method || "Cash",
          date: p.date || p.purchase_date
        });
      }
    });
    supplierPayments.forEach((p) => {
      flows.push({
        amount: number(p.amount),
        method: p.method || p.payment_method || "Cash",
        date: p.date || p.payment_date
      });
    });
    return flows;
  })();
  const expenseCashFlows = expenses.map((e) => ({
    amount: number(e.amount),
    method: e.method || e.payment_method || "Cash",
    date: e.date || e.expense_date
  }));
  const cashReceived = customerCashFlows
    .filter((x) => methodType(x.method) === "cash")
    .reduce((sum, x) => sum + x.amount, 0);
  const bankReceived = customerCashFlows
    .filter((x) => methodType(x.method) === "bank")
    .reduce((sum, x) => sum + x.amount, 0);
  const cardReceived = customerCashFlows
    .filter((x) => methodType(x.method) === "card")
    .reduce((sum, x) => sum + x.amount, 0);
  const cashPaidToSuppliers = supplierCashFlows
    .filter((x) => methodType(x.method) === "cash")
    .reduce((sum, x) => sum + x.amount, 0);
  const bankPaidToSuppliers = supplierCashFlows
    .filter((x) => methodType(x.method) === "bank")
    .reduce((sum, x) => sum + x.amount, 0);
  const cardPaidToSuppliers = supplierCashFlows
    .filter((x) => methodType(x.method) === "card")
    .reduce((sum, x) => sum + x.amount, 0);
  const cashExpenses = expenseCashFlows
    .filter((x) => methodType(x.method) === "cash")
    .reduce((sum, x) => sum + x.amount, 0);
  const bankExpenses = expenseCashFlows
    .filter((x) => methodType(x.method) === "bank")
    .reduce((sum, x) => sum + x.amount, 0);
  const cardExpenses = expenseCashFlows
    .filter((x) => methodType(x.method) === "card")
    .reduce((sum, x) => sum + x.amount, 0);
  const cashInHand =
    cashReceived - cashPaidToSuppliers - cashExpenses;
  const bankBalance =
    bankReceived - bankPaidToSuppliers - bankExpenses;
  const cardBalance =
    cardReceived - cardPaidToSuppliers - cardExpenses;
  // Cost of goods sold and profit.
  let costOfGoodsSold = 0;
  let estimatedCostLines = 0;
  invoices
    .filter((i) => i.status !== "Draft" && i.status !== "Rejected")
    .forEach((invoice) => {
      (invoice.items || []).forEach((item) => {
        let unitCost = number(item.unit_cost ?? item.cost);
        if (unitCost <= 0) {
          const product = products.find(
            (p) =>
              String(p.id) === String(item.product_id) ||
              String(p.client_id) === String(item.product_client_id) ||
              p.name === item.product
          );
          unitCost = number(product?.buy);
          estimatedCostLines += 1;
        }
        costOfGoodsSold += number(item.qty) * unitCost;
      });
    });
  const grossProfit = totalSales - costOfGoodsSold;
  const netProfit = grossProfit - expenseTotal;
  const billTotal = Math.max(
    0,
    number(bill.qty) * number(bill.price) - number(bill.discount)
  );
  const filtered = (rows, fields) =>
    rows.filter((row) =>
      fields.some((field) =>
        String(row[field] ?? "")
          .toLowerCase()
          .includes(search.toLowerCase())
      )
    );
  const updateForm = (key, value) =>
    setForm((old) => ({ ...old, [key]: value }));
  const flash = (msg) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3000);
  };
  // First-time PIN setup
function setupAdminPin(e) {
  e.preventDefault();
  if (!/^\d{4}$/.test(pinInput)) {
    return setPinError("PIN must contain exactly 4 digits.");
  }
  if (pinInput !== confirmPin) {
    return setPinError("PINs do not match.");
  }
  localStorage.setItem("oilcare_admin_pin", pinInput);
  setSavedPin(pinInput);
  setIsUnlocked(true);
  setPinInput("");
  setConfirmPin("");
  setPinError("");
}
// Unlock software
function unlockAdmin(e) {
  e.preventDefault();
  if (pinInput === savedPin) {
    setIsUnlocked(true);
    setPinInput("");
    setPinError("");
  } else {
    setPinError("Incorrect PIN. Please try again.");
    setPinInput("");
  }
}
// Logout / Lock software
function lockAdmin() {
  setIsUnlocked(false);
  setPinInput("");
  setPinError("");
  setMenuOpen(false);
  setProfileOpen(false);
  setChangePinOpen(false);
}

// Update the existing 4-digit Admin PIN.
function changeAdminPin(e) {
  e.preventDefault();

  if (currentPinInput !== savedPin) {
    return flash("Current PIN is incorrect.");
  }

  if (!/^\\d{4}$/.test(newPinInput)) {
    return flash("New PIN must contain exactly 4 digits.");
  }

  if (newPinInput !== confirmNewPinInput) {
    return flash("New PINs do not match.");
  }

  localStorage.setItem("oilcare_admin_pin", newPinInput);
  setSavedPin(newPinInput);
  setCurrentPinInput("");
  setNewPinInput("");
  setConfirmNewPinInput("");
  setChangePinOpen(false);
  flash("Admin PIN updated successfully.");
}

function openProfileMenu(anchor) {
  setMenuAnchor(anchor);
  setMenuOpen((open) => (menuAnchor === anchor ? !open : true));
}

function openMyProfile() {
  setMenuOpen(false);
  setProfileOpen(true);
}

function openAccountSettings() {
  setMenuOpen(false);
  setPage("Settings");
  setSearch("");
  resetForm();
}

function openChangePin() {
  setMenuOpen(false);
  setCurrentPinInput("");
  setNewPinInput("");
  setConfirmNewPinInput("");
  setChangePinOpen(true);
}
  const resetForm = () => setForm({});
  function addRow(setter, values, required = []) {
    if (
      required.some((key) =>
        !String(values[key] ?? "").trim()
      )
    ) {
      return flash("Please fill all required fields.");
    }
    const id = makeId("record");
    setter((old) => [
      ...old,
      {
        id,
        client_id: id,
        ...values
      }
    ]);
    resetForm();
    setSearch("");
    flash("Record added successfully.");
  }
  // =====================================
  // CREATE INVOICE
  // =====================================
  function createInvoice(mode) {
    if (!bill.customer.trim() || !bill.phone.trim()) {
      return flash("Customer name and phone are required.");
    }
    const quantity = number(bill.qty);
    const price = number(bill.price);
    const discount = number(bill.discount);
    const paid = number(bill.paid);
    const subtotal = quantity * price;
    if (
      quantity <= 0 ||
      price < 0 ||
      discount < 0 ||
      paid < 0
    ) {
      return flash("Please enter valid invoice values.");
    }
    if (discount > subtotal) {
      return flash("Discount cannot be greater than subtotal.");
    }
    if (paid > billTotal) {
      return flash("Paid amount cannot exceed invoice total.");
    }
    const selectedProduct = products.find(
      (p) => p.name === bill.product
    );
    if (mode !== "Draft" && bill.product) {
      if (!selectedProduct) {
        return flash("Selected product was not found.");
      }
      if (number(selectedProduct.qty) < quantity) {
        return flash("Not enough stock available.");
      }
    }
    const id = makeId("INV");
    const status = mode === "Draft" ? "Draft" : "Pending Approval";
    const invoice = {
      id,
      client_id: id,
      invoice_number: id,
      customer: bill.customer.trim(),
      customer_name: bill.customer.trim(),
      phone: bill.phone.trim(),
      vehicle: bill.vehicle || "-",
      mileage: number(bill.mileage),
      service: bill.service,
      date: today,
      invoice_date: today,
      subtotal,
      discount,
      tax: 0,
      total: billTotal,
      total_amount: billTotal,
      paid,
      paid_amount: paid,
      payment_status: paymentStatus(paid, billTotal),
      status,
      items: bill.product
        ? [
            {
              product: bill.product,
              item_name: bill.product,
              product_id: selectedProduct?.id ?? null,
              product_client_id:
                selectedProduct?.client_id ||
                String(selectedProduct?.id || ""),
              qty: quantity,
              quantity,
              price,
              unit_price: price,
              unit_cost: number(selectedProduct?.buy),
              total: subtotal,
              total_price: subtotal
            }
          ]
        : []
    };
    setInvoices((old) => [invoice, ...old]);
    // Save initial customer payment in payment history.
    if (paid > 0) {
      const paymentId = `${id}:initial-payment`;
      setPayments((old) => [
        {
          id: paymentId,
          client_id: paymentId,
          invoice: id,
          invoice_id: id,
          amount: paid,
          method: bill.paymentMethod || "Cash",
          payment_method: bill.paymentMethod || "Cash",
          date: today,
          payment_date: today,
          notes: "Initial invoice payment"
        },
        ...old
      ]);
    }
    if (mode !== "Draft" && bill.product) {
      setProducts((old) =>
        old.map((p) =>
          p.name === bill.product
            ? {
                ...p,
                qty: Math.max(0, number(p.qty) - quantity)
              }
            : p
        )
      );
    }
    flash(`${id} saved as ${status}.`);
    if (mode !== "Draft") {
      setBill({
        customer: "",
        phone: "",
        vehicle: "",
        service: "Oil Change",
        product: "",
        qty: 1,
        price: 0,
        discount: 0,
        paid: 0,
        mileage: "",
        paymentMethod: "Cash"
      });
    }
  }
  // =====================================
  // COMMON TABLE
  // =====================================
  const commonTable = (headers, rows, render) => (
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
            rows.map(render)
          ) : (
            <tr>
              <td colSpan={headers.length} className="empty">
                No records found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
  const deleteButton = (setter, id) => (
    <button
      className="btn danger small"
      onClick={() => {
        setter((old) => old.filter((x) => x.id !== id));
        flash("Record removed.");
      }}
    >
      Delete
    </button>
  );
  // =====================================
  // DASHBOARD
  // =====================================
  function dashboard() {
    const loanLiability = 0;
    const totalActivity =
      totalSales + purchaseTotal + expenseTotal + loanLiability;
    const chartValues = Array(12).fill(0);
    invoices.forEach((invoice) => {
      if (invoice.status === "Draft" || invoice.status === "Rejected") {
        return;
      }
      const date = new Date(`${dateOf(invoice.date)}T00:00:00`);
      if (
        !Number.isNaN(date.getTime()) &&
        date.getFullYear() === new Date().getFullYear()
      ) {
        chartValues[date.getMonth()] += number(invoice.total);
      }
    });
    const maxMonthValue = Math.max(...chartValues, 1);
    const percentages =
      totalActivity > 0
        ? [
            totalSales,
            purchaseTotal,
            expenseTotal,
            loanLiability
          ].map((value) => (value / totalActivity) * 100)
        : [25, 25, 25, 25];
    const salesEnd = percentages[0];
    const purchaseEnd = salesEnd + percentages[1];
    const expenseEnd = purchaseEnd + percentages[2];
    const donutStyle = {
      background: `conic-gradient(
        #2d78ee 0 ${salesEnd}%,
        #f2b34f ${salesEnd}% ${purchaseEnd}%,
        #a78bfa ${purchaseEnd}% ${expenseEnd}%,
        #22b98a ${expenseEnd}% 100%
      )`
    };
    return (
      <>
        <div className="welcome">
          <div>
            <p className="eyebrow">BUSINESS OVERVIEW</p>
            <h2>Welcome back, Admin 👋</h2>
            <p>Manage your workshop business at a glance.</p>
          </div>
          <div className="dashboard-actions">
            <button
              className="btn purchase-action"
              onClick={() => setPage("Stock / Inventory")}
            >
              ＋ Add Item
            </button>
            <button
              className="btn sale-action"
              onClick={() => setPage("Sales / Billing")}
            >
              ＋ Add Sale
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setPage("Purchases");
                resetForm();
                setSearch("");
              }}
            >
              ＋ Add Purchase
            </button>
          </div>
        </div>
        <div className="stats dashboard-stats">
          <Stat
            label="Total Payable"
            value={money(totalPayable)}
            icon="↑"
            tone="purple"
            foot="Supplier outstanding balance"
          />
          <Stat
            label="Total Receivable"
            value={money(totalReceivable)}
            icon="↓"
            tone="blue"
            foot="Customer outstanding balance"
          />
          <Stat
            label="Total Stock"
            value={money(stockValue)}
            icon="▣"
            tone="green"
            foot="Current stock value"
          />
          <Stat
            label="Cash in Hand"
            value={money(cashInHand)}
            icon="₨"
            tone="orange"
            foot="Cash received less cash payments"
          />
        </div>
        <div className="stats">
          <Stat
            label="Bank Balance"
            value={money(bankBalance)}
            icon="▤"
            tone="blue"
            foot="Bank receipts less bank payments"
          />
          <Stat
            label="Gross Profit"
            value={money(grossProfit)}
            icon="↗"
            tone="green"
            foot="Sales less cost of goods sold"
          />
          <Stat
            label="Net Profit"
            value={money(netProfit)}
            icon="✓"
            tone="purple"
            foot="Gross profit less expenses"
          />
          <Stat
            label="Low Stock Items"
            value={lowStock}
            icon="!"
            tone="orange"
            foot="Products at minimum stock"
          />
        </div>
        <div className="dashboard-grid">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>Sales Overview</h3>
                <p>Monthly sales for {new Date().getFullYear()}</p>
              </div>
              <span className="pill">Monthly</span>
            </div>
            <div className="chart-bars">
              {chartValues.map((value, index) => (
                <div
                  className="bar-col"
                  key={index}
                  title={`${money(value)} sales`}
                >
                  <div
                    className="bar"
                    style={{
                      height: `${
                        value > 0
                          ? Math.max(7, (value / maxMonthValue) * 100)
                          : 3
                      }%`
                    }}
                  />
                  <small>
                    {[
                      "Jan", "Feb", "Mar", "Apr",
                      "May", "Jun", "Jul", "Aug",
                      "Sep", "Oct", "Nov", "Dec"
                    ][index]}
                  </small>
                </div>
              ))}
            </div>
            <p className="chart-empty-note">
              {totalSales === 0
                ? "Monthly sales will appear here after invoices are added."
                : `Total recorded sales: ${money(totalSales)}`}
            </p>
          </section>
          <section className="panel sales-breakdown-panel">
            <div className="panel-head">
              <div>
                <h3>Business Overview</h3>
                <p>Purchase, sale, expense and liability</p>
              </div>
              <span className="pill">All time</span>
            </div>
            <div className="donut-area">
              <div className="donut" style={donutStyle}>
                <div>
                  <b>{money(totalActivity)}</b>
                  <small>Total Activity</small>
                </div>
              </div>
              <div className="legend activity-legend">
                <span>
                  <i className="dot paid" /> Sale <b>{money(totalSales)}</b>
                </span>
                <span>
                  <i className="dot pending" /> Purchase <b>{money(purchaseTotal)}</b>
                </span>
                <span>
                  <i className="dot expense" /> Expense <b>{money(expenseTotal)}</b>
                </span>
                <span>
                  <i className="dot liability" /> Liability <b>{money(loanLiability)}</b>
                </span>
              </div>
            </div>
          </section>
        </div>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Financial Summary</h3>
              <p>Business financial position</p>
            </div>
            <button
              className="btn light"
              onClick={() => setPage("Reports")}
            >
              View Reports
            </button>
          </div>
          <div className="report-list">
            <div><span>Total Sales</span><b>{money(totalSales)}</b></div>
            <div><span>Total Purchases</span><b>{money(purchaseTotal)}</b></div>
            <div><span>Total Expenses</span><b>{money(expenseTotal)}</b></div>
            <div><span>Customer Receivable</span><b>{money(totalReceivable)}</b></div>
            <div><span>Supplier Payable</span><b>{money(totalPayable)}</b></div>
            <div><span>Gross Profit</span><b>{money(grossProfit)}</b></div>
            <div><span>Net Profit</span><b>{money(netProfit)}</b></div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>👥 All Users / User-wise Information</h3>
              <p>Workshop team information</p>
            </div>
            <button
              className="btn light"
              onClick={() => setPage("Users & Approvals")}
            >
              Manage Users
            </button>
          </div>
          {commonTable(
            ["Name", "Email", "Role", "Status"],
            users,
            (user) => (
              <tr key={user.id}>
                <td className="strong">{user.name}</td>
                <td>{user.email || "-"}</td>
                <td>{user.role}</td>
                <td><Status value={user.status} /></td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // INVENTORY
  // =====================================
  function inventory() {
    const rows = filtered(products, ["name", "brand", "category", "sku"]);
    return (
      <>
        <div className="page-tools">
          <p className="muted">
            Manage oils, filters and workshop products.
          </p>
          <span className="pill">Stock value: {money(stockValue)}</span>
        </div>
        <div className="form-panel">
          <h3>Add Product</h3>
          <div className="form-grid">
            <Field label="Product Name *" value={form.name || ""} onChange={(v) => updateForm("name", v)} placeholder="e.g. Engine Oil 10W-40" />
            <Field label="Brand" value={form.brand || ""} onChange={(v) => updateForm("brand", v)} />
            <SelectField label="Category" value={form.category || "Engine Oil"} onChange={(v) => updateForm("category", v)} options={["Engine Oil", "Oil Filter", "Air Filter", "Other"]} />
            <Field label="SKU / Code" value={form.sku || ""} onChange={(v) => updateForm("sku", v)} />
            <Field label="Opening Quantity" type="number" value={form.qty ?? ""} onChange={(v) => updateForm("qty", v)} />
            <Field label="Purchase Price" type="number" value={form.buy ?? ""} onChange={(v) => updateForm("buy", v)} />
            <Field label="Sale Price" type="number" value={form.sale ?? ""} onChange={(v) => updateForm("sale", v)} />
            <Field label="Minimum Stock" type="number" value={form.min ?? "5"} onChange={(v) => updateForm("min", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() => {
              if (!form.name?.trim()) {
                return flash("Product name is required.");
              }
              const qty = number(form.qty);
              const buy = number(form.buy);
              const sale = number(form.sale);
              const min = number(form.min ?? 5);
              if (qty < 0 || buy < 0 || sale < 0 || min < 0) {
                return flash("Product quantities and prices cannot be negative.");
              }
              const productName = form.name.trim();
              if (
                products.some(
                  (p) => p.name?.toLowerCase() === productName.toLowerCase()
                )
              ) {
                return flash("This product already exists.");
              }
              const id = makeId("product");
              setProducts((old) => [
                ...old,
                {
                  id,
                  client_id: id,
                  name: productName,
                  brand: form.brand || "",
                  category: form.category || "Engine Oil",
                  sku: form.sku || "",
                  qty,
                  buy,
                  sale,
                  min
                }
              ]);
              resetForm();
              flash("Product added successfully.");
            }}
          >
            Add Product
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Inventory List ({products.length})</h3>
            <Search value={search} setValue={setSearch} />
          </div>
          {commonTable(
            [
              "Product", "Brand", "Category", "SKU",
              "Qty", "Purchase", "Sale", "Stock Status", "Action"
            ],
            rows,
            (p) => (
              <tr key={p.id}>
                <td className="strong">{p.name}</td>
                <td>{p.brand}</td>
                <td>{p.category}</td>
                <td>{p.sku}</td>
                <td>{number(p.qty)}</td>
                <td>{money(p.buy)}</td>
                <td>{money(p.sale)}</td>
                <td>
                  <Status
                    value={
                      number(p.qty) === 0
                        ? "Out of Stock"
                        : number(p.qty) <= number(p.min)
                          ? "Low Stock"
                          : "In Stock"
                    }
                  />
                </td>
                <td>{deleteButton(setProducts, p.id)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // CUSTOMERS
  // =====================================
  function customersPage() {
    const rows = filtered(customers, ["name", "phone", "email", "address"]);
    return (
      <>
        <div className="form-panel">
          <h3>Add Customer</h3>
          <div className="form-grid">
            <Field label="Customer Name *" value={form.name || ""} onChange={(v) => updateForm("name", v)} />
            <Field label="Phone *" value={form.phone || ""} onChange={(v) => updateForm("phone", v)} />
            <Field label="Email" value={form.email || ""} onChange={(v) => updateForm("email", v)} />
            <Field label="Address" value={form.address || ""} onChange={(v) => updateForm("address", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() =>
              addRow(
                setCustomers,
                {
                  name: form.name,
                  phone: form.phone,
                  email: form.email || "",
                  address: form.address || ""
                },
                ["name", "phone"]
              )
            }
          >
            Add Customer
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Customers ({customers.length})</h3>
            <Search value={search} setValue={setSearch} />
          </div>
          {commonTable(
            ["Name", "Phone", "Email", "Address", "Action"],
            rows,
            (c) => (
              <tr key={c.id}>
                <td className="strong">{c.name}</td>
                <td>{c.phone}</td>
                <td>{c.email || "-"}</td>
                <td>{c.address || "-"}</td>
                <td>{deleteButton(setCustomers, c.id)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // VEHICLES
  // =====================================
  function vehiclesPage() {
    const rows = filtered(vehicles, ["owner", "reg", "company", "model"]);
    return (
      <>
        <div className="form-panel">
          <h3>Register Vehicle</h3>
          <div className="form-grid">
            <Field label="Owner Name *" value={form.owner || ""} onChange={(v) => updateForm("owner", v)} />
            <Field label="Registration No. *" value={form.reg || ""} onChange={(v) => updateForm("reg", v)} />
            <Field label="Company" value={form.company || ""} onChange={(v) => updateForm("company", v)} />
            <Field label="Model" value={form.model || ""} onChange={(v) => updateForm("model", v)} />
            <Field label="Current Mileage" type="number" value={form.mileage ?? ""} onChange={(v) => updateForm("mileage", v)} />
            <Field label="Next Oil Change At" type="number" value={form.next ?? ""} onChange={(v) => updateForm("next", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() =>
              addRow(
                setVehicles,
                {
                  owner: form.owner,
                  reg: form.reg,
                  company: form.company || "",
                  model: form.model || "",
                  mileage: number(form.mileage),
                  next: number(form.next)
                },
                ["owner", "reg"]
              )
            }
          >
            Add Vehicle
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Vehicles ({vehicles.length})</h3>
            <Search value={search} setValue={setSearch} />
          </div>
          {commonTable(
            [
              "Owner", "Registration", "Company",
              "Model", "Mileage", "Next Service", "Action"
            ],
            rows,
            (v) => (
              <tr key={v.id}>
                <td>{v.owner}</td>
                <td className="strong">{v.reg}</td>
                <td>{v.company}</td>
                <td>{v.model}</td>
                <td>{v.mileage}</td>
                <td>{v.next}</td>
                <td>{deleteButton(setVehicles, v.id)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // BILLING
  // =====================================
  function billingPage() {
    return (
      <div className="billing-layout">
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>Customer & Vehicle</h3>
              <p>Enter customer details for this service</p>
            </div>
            <span className="pill">New invoice</span>
          </div>
          <div className="form-grid">
            <Field label="Customer Name *" value={bill.customer} onChange={(v) => setBill({ ...bill, customer: v })} />
            <Field label="Phone Number *" value={bill.phone} onChange={(v) => setBill({ ...bill, phone: v })} />
            <Field label="Vehicle Registration" value={bill.vehicle} onChange={(v) => setBill({ ...bill, vehicle: v })} />
            <Field label="Current Mileage" type="number" value={bill.mileage} onChange={(v) => setBill({ ...bill, mileage: v })} />
          </div>
          <h3 className="subheading">Service & Product</h3>
          <div className="form-grid">
            <SelectField
              label="Service"
              value={bill.service}
              onChange={(v) => setBill({ ...bill, service: v })}
              options={[
                "Oil Change",
                "Oil + Filter Change",
                "General Service",
                "Other"
              ]}
            />
            <SelectField
              label="Product"
              value={bill.product}
              onChange={(v) => {
                const p = products.find((x) => x.name === v);
                setBill({
                  ...bill,
                  product: v,
                  price: p?.sale ?? bill.price
                });
              }}
              options={products.map((p) => p.name)}
            />
            <Field label="Quantity" type="number" value={bill.qty} onChange={(v) => setBill({ ...bill, qty: v })} />
            <Field label="Unit Price (Rs.)" type="number" value={bill.price} onChange={(v) => setBill({ ...bill, price: v })} />
            <Field label="Discount (Rs.)" type="number" value={bill.discount} onChange={(v) => setBill({ ...bill, discount: v })} />
            <Field label="Paid Amount (Rs.)" type="number" value={bill.paid} onChange={(v) => setBill({ ...bill, paid: v })} />
            <SelectField
              label="Payment Method"
              value={bill.paymentMethod}
              onChange={(v) => setBill({ ...bill, paymentMethod: v })}
              options={["Cash", "Bank Transfer", "Card", "Other"]}
            />
          </div>
        </section>
        <aside className="total-card">
          <h3>Invoice Summary</h3>
          <div className="total-line">
            <span>Subtotal</span>
            <b>{money(number(bill.qty) * number(bill.price))}</b>
          </div>
          <div className="total-line">
            <span>Discount</span>
            <b>{money(bill.discount)}</b>
          </div>
          <div className="total-line grand">
            <span>Total</span>
            <b>{money(billTotal)}</b>
          </div>
          <div className="total-line">
            <span>Paid</span>
            <b>{money(bill.paid)}</b>
          </div>
          <div className="total-line">
            <span>Balance</span>
            <b>{money(Math.max(0, billTotal - number(bill.paid)))}</b>
          </div>
          <button
            className="btn light full"
            onClick={() => createInvoice("Draft")}
          >
            Save as Draft
          </button>
          <button
            className="btn primary full"
            onClick={() => createInvoice("Pending")}
          >
            Save & Next
          </button>
          <button
            className="btn outline full"
            onClick={() => createInvoice("Pending")}
          >
            Save & Exit
          </button>
          <p className="hint">
            Initial payments are automatically saved in customer payment
            history. Partner invoices remain Pending Approval.
          </p>
        </aside>
      </div>
    );
  }
  // =====================================
  // PURCHASES
  // =====================================
  function purchasesPage() {
    const rows = filtered(purchases, [
      "supplier",
      "product",
      "reference"
    ]);
    return (
      <>
        <div className="form-panel">
          <h3>Record Purchase / Stock In</h3>
          <div className="form-grid">
            <SelectField
              label="Supplier"
              value={form.supplier || ""}
              onChange={(v) => updateForm("supplier", v)}
              options={suppliers.map((s) => s.name)}
            />
            <SelectField
              label="Select Product *"
              value={form.product || ""}
              onChange={(v) => updateForm("product", v)}
              options={products.map((p) => p.name)}
            />
            <Field label="Invoice / Reference" value={form.reference || ""} onChange={(v) => updateForm("reference", v)} />
            <Field label="Quantity" type="number" value={form.qty ?? ""} onChange={(v) => updateForm("qty", v)} />
            <Field label="Unit Cost (Rs.)" type="number" value={form.cost ?? ""} onChange={(v) => updateForm("cost", v)} />
            <Field label="Initial Paid Amount (Rs.)" type="number" value={form.paid ?? "0"} onChange={(v) => updateForm("paid", v)} />
            <SelectField
              label="Payment Method"
              value={form.paymentMethod || "Cash"}
              onChange={(v) => updateForm("paymentMethod", v)}
              options={["Cash", "Bank Transfer", "Card", "Other"]}
            />
            <Field label="Purchase Date" type="date" value={form.date || today} onChange={(v) => updateForm("date", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() => {
              const qty = number(form.qty);
              const cost = number(form.cost);
              const paid = number(form.paid);
              const total = qty * cost;
              if (!form.product?.trim()) {
                return flash("Please select a product.");
              }
              const selectedProduct = products.find(
                (p) =>
                  p.name?.toLowerCase() === form.product.toLowerCase()
              );
              if (!selectedProduct) {
                return flash("Selected product does not exist.");
              }
              if (qty <= 0 || cost <= 0 || paid < 0) {
                return flash("Enter valid quantity, cost and paid amount.");
              }
              if (paid > total) {
                return flash("Initial paid amount cannot exceed purchase total.");
              }
              const id = makeId("purchase");
              const purchase = {
                id,
                client_id: id,
                product_id: selectedProduct.id,
                product_client_id:
                  selectedProduct.client_id || String(selectedProduct.id),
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
                payment_status: paymentStatus(paid, total)
              };
              setPurchases((old) => [purchase, ...old]);
              setProducts((old) =>
                old.map((p) =>
                  p.id === selectedProduct.id
                    ? {
                        ...p,
                        qty: number(p.qty) + qty,
                        buy: cost
                      }
                    : p
                )
              );
              resetForm();
              flash("Purchase recorded and stock increased.");
            }}
          >
            Save Purchase
          </button>
          {products.length === 0 && (
            <p className="hint">
              Add a product in Stock / Inventory first.
            </p>
          )}
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Purchase History</h3>
            <Search value={search} setValue={setSearch} />
          </div>
          {commonTable(
            [
              "Date", "Supplier", "Product", "Reference",
              "Qty", "Unit Cost", "Total", "Paid", "Balance", "Status"
            ],
            rows,
            (p) => {
              const total = number(p.total_amount) ||
                number(p.qty) * number(p.cost);
              const balance = Math.max(0, total - number(p.paid));
              return (
                <tr key={p.id}>
                  <td>{dateOf(p.date)}</td>
                  <td>{p.supplier}</td>
                  <td>{p.product}</td>
                  <td>{p.reference}</td>
                  <td>{p.qty}</td>
                  <td>{money(p.cost)}</td>
                  <td>{money(total)}</td>
                  <td>{money(p.paid)}</td>
                  <td>{money(balance)}</td>
                  <td><Status value={paymentStatus(p.paid, total)} /></td>
                </tr>
              );
            }
          )}
        </section>
        <SupplierSettlement
          purchases={purchases}
          supplierPayments={supplierPayments}
          setSupplierPayments={setSupplierPayments}
          setPurchases={setPurchases}
          flash={flash}
          today={today}
          money={money}
          paymentStatus={paymentStatus}
        />
        <section className="panel">
          <div className="panel-head">
            <h3>Supplier Payment History</h3>
          </div>
          {commonTable(
            ["Date", "Supplier", "Purchase", "Method", "Amount", "Reference"],
            supplierPayments,
            (p) => (
              <tr key={p.id}>
                <td>{dateOf(p.date || p.payment_date)}</td>
                <td>{p.supplier || "-"}</td>
                <td>{p.purchase || p.purchase_id || "-"}</td>
                <td>{p.method || p.payment_method || "Cash"}</td>
                <td>{money(p.amount)}</td>
                <td>{p.reference_number || "-"}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // SUPPLIERS
  // =====================================
  function suppliersPage() {
    const rows = filtered(suppliers, ["name", "phone", "company"]);
    const supplierBalance = (supplierName) =>
      purchases
        .filter((p) => p.supplier === supplierName)
        .reduce((sum, p) => {
          const total = number(p.total_amount) ||
            number(p.qty) * number(p.cost);
          return sum + Math.max(0, total - number(p.paid));
        }, 0);
    return (
      <>
        <div className="form-panel">
          <h3>Add Supplier</h3>
          <div className="form-grid">
            <Field label="Supplier Name *" value={form.name || ""} onChange={(v) => updateForm("name", v)} />
            <Field label="Phone" value={form.phone || ""} onChange={(v) => updateForm("phone", v)} />
            <Field label="Company" value={form.company || ""} onChange={(v) => updateForm("company", v)} />
            <Field label="Address" value={form.address || ""} onChange={(v) => updateForm("address", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() =>
              addRow(
                setSuppliers,
                {
                  name: form.name,
                  phone: form.phone || "",
                  company: form.company || "",
                  address: form.address || ""
                },
                ["name"]
              )
            }
          >
            Add Supplier
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Suppliers</h3>
            <Search value={search} setValue={setSearch} />
          </div>
          {commonTable(
            [
              "Name", "Phone", "Company",
              "Address", "Outstanding", "Action"
            ],
            rows,
            (s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{s.phone}</td>
                <td>{s.company}</td>
                <td>{s.address}</td>
                <td>{money(supplierBalance(s.name))}</td>
                <td>{deleteButton(setSuppliers, s.id)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // EXPENSES
  // =====================================
  function expensesPage() {
    const rows = filtered(expenses, ["title", "category", "note"]);
    return (
      <>
        <div className="stats one">
          <Stat
            label="Recorded Expenses"
            value={money(expenseTotal)}
            icon="−"
            tone="orange"
            foot={`${expenses.length} entries`}
          />
        </div>
        <div className="form-panel">
          <h3>Add Expense</h3>
          <div className="form-grid">
            <Field label="Expense Title *" value={form.title || ""} onChange={(v) => updateForm("title", v)} />
            <SelectField
              label="Category"
              value={form.category || "Rent"}
              onChange={(v) => updateForm("category", v)}
              options={[
                "Rent", "Electricity", "Salaries",
                "Transport", "Tea / Food", "Other"
              ]}
            />
            <Field label="Amount (Rs.) *" type="number" value={form.amount ?? ""} onChange={(v) => updateForm("amount", v)} />
            <SelectField
              label="Payment Method"
              value={form.method || "Cash"}
              onChange={(v) => updateForm("method", v)}
              options={["Cash", "Bank Transfer", "Card", "Other"]}
            />
            <Field label="Date" type="date" value={form.date || today} onChange={(v) => updateForm("date", v)} />
            <Field label="Notes" value={form.note || ""} onChange={(v) => updateForm("note", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() => {
              if (!form.title?.trim() || number(form.amount) <= 0) {
                return flash("Enter expense title and a valid amount.");
              }
              addRow(setExpenses, {
                title: form.title,
                category: form.category || "Other",
                amount: number(form.amount),
                method: form.method || "Cash",
                payment_method: form.method || "Cash",
                date: form.date || today,
                note: form.note || ""
              }, ["title"]);
            }}
          >
            Save Expense
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Expense History</h3>
            <Search value={search} setValue={setSearch} />
          </div>
          {commonTable(
            ["Date", "Title", "Category", "Method", "Notes", "Amount", "Action"],
            rows,
            (e) => (
              <tr key={e.id}>
                <td>{dateOf(e.date)}</td>
                <td>{e.title}</td>
                <td>{e.category}</td>
                <td>{e.method || e.payment_method || "Cash"}</td>
                <td>{e.note}</td>
                <td>{money(e.amount)}</td>
                <td>{deleteButton(setExpenses, e.id)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // ACCOUNTS
  // =====================================
  function accountsPage() {
    const balance = totalReceivable;
    return (
      <>
        <div className="stats">
          <Stat label="Total Invoiced" value={money(totalSales)} icon="▤" tone="blue" foot="Approved / active invoices" />
          <Stat label="Received" value={money(totalPaid)} icon="✓" tone="green" foot="Customer payments" />
          <Stat label="Customer Balance" value={money(balance)} icon="◷" tone="orange" foot="Outstanding receivables" />
        </div>
        <div className="stats">
          <Stat label="Cash in Hand" value={money(cashInHand)} icon="₨" tone="orange" foot="Cash balance" />
          <Stat label="Bank Balance" value={money(bankBalance)} icon="▤" tone="blue" foot="Bank balance" />
          <Stat label="Card Balance" value={money(cardBalance)} icon="▣" tone="purple" foot="Card receipts less payments" />
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Customer Receivables</h3>
          </div>
          {commonTable(
            [
              "Invoice", "Customer", "Invoice Total",
              "Received", "Balance", "Status"
            ],
            invoices.filter(
              (i) =>
                i.status !== "Draft" &&
                number(i.total) > number(i.paid)
            ),
            (i) => (
              <tr key={i.id}>
                <td>{i.id}</td>
                <td>{i.customer}</td>
                <td>{money(i.total)}</td>
                <td>{money(i.paid)}</td>
                <td>{money(number(i.total) - number(i.paid))}</td>
                <td>
                  <Status value={paymentStatus(i.paid, i.total)} />
                </td>
              </tr>
            )
          )}
        </section>
        <div className="form-panel">
          <h3>Record Customer Payment</h3>
          <div className="form-grid">
            <SelectField
              label="Invoice"
              value={form.invoice || ""}
              onChange={(v) => updateForm("invoice", v)}
              options={invoices
                .filter((i) => number(i.total) > number(i.paid))
                .map((i) => i.id)}
            />
            <Field label="Amount (Rs.)" type="number" value={form.amount ?? ""} onChange={(v) => updateForm("amount", v)} />
            <SelectField
              label="Method"
              value={form.method || "Cash"}
              onChange={(v) => updateForm("method", v)}
              options={["Cash", "Bank Transfer", "Card", "Other"]}
            />
            <Field label="Date" type="date" value={form.date || today} onChange={(v) => updateForm("date", v)} />
            <Field label="Reference Number" value={form.reference || ""} onChange={(v) => updateForm("reference", v)} />
            <Field label="Notes" value={form.note || ""} onChange={(v) => updateForm("note", v)} />
          </div>
          <button
            className="btn primary"
            onClick={() => {
              const inv = invoices.find((i) => i.id === form.invoice);
              const amount = number(form.amount);
              if (!inv || amount <= 0) {
                return flash("Select invoice and enter a valid amount.");
              }
              const remaining =
                number(inv.total) - number(inv.paid);
              if (amount > remaining) {
                return flash("Payment cannot exceed remaining balance.");
              }
              const paymentId = makeId("customer-payment");
              const newPaid = number(inv.paid) + amount;
              setInvoices((old) =>
                old.map((i) =>
                  i.id === inv.id
                    ? {
                        ...i,
                        paid: newPaid,
                        paid_amount: newPaid,
                        payment_status: paymentStatus(newPaid, i.total),
                        status:
                          newPaid >= number(i.total)
                            ? "Paid"
                            : "Partially Paid"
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
                  reference_number: form.reference || "",
                  notes: form.note || ""
                },
                ...old
              ]);
              resetForm();
              flash("Customer payment recorded.");
            }}
          >
            Record Payment
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Customer Payment History</h3>
          </div>
          {commonTable(
            ["Date", "Invoice", "Method", "Reference", "Amount"],
            payments,
            (p) => (
              <tr key={p.id}>
                <td>{dateOf(p.date || p.payment_date)}</td>
                <td>{p.invoice || p.invoice_id}</td>
                <td>{p.method || p.payment_method || "Cash"}</td>
                <td>{p.reference_number || "-"}</td>
                <td>{money(p.amount)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // REPORTS
  // =====================================
  function reportsPage() {
    const periodInvoices = invoices.filter(
      (i) =>
        i.status !== "Draft" &&
        i.status !== "Rejected" &&
        isInPeriod(i.date || i.invoice_date, reportPeriod)
    );
    const periodPurchases = purchases.filter(
      (p) => isInPeriod(p.date || p.purchase_date, reportPeriod)
    );
    const periodExpenses = expenses.filter(
      (e) => isInPeriod(e.date || e.expense_date, reportPeriod)
    );
    const periodPayments = payments.filter(
      (p) => isInPeriod(p.date || p.payment_date, reportPeriod)
    );
    const periodSupplierPayments = supplierPayments.filter(
      (p) => isInPeriod(p.date || p.payment_date, reportPeriod)
    );
    const periodSales = periodInvoices.reduce(
      (sum, i) => sum + number(i.total),
      0
    );
    const periodReceived = periodPayments.reduce(
      (sum, p) => sum + number(p.amount),
      0
    );
    const periodPurchaseTotal = periodPurchases.reduce(
      (sum, p) =>
        sum + (number(p.total_amount) || number(p.qty) * number(p.cost)),
      0
    );
    const periodExpenseTotal = periodExpenses.reduce(
      (sum, e) => sum + number(e.amount),
      0
    );
    const periodSupplierPaid = periodSupplierPayments.reduce(
      (sum, p) => sum + number(p.amount),
      0
    );
    return (
      <>
        <div className="form-panel">
          <div className="panel-head">
            <div>
              <h3>Financial Report Period</h3>
              <p>Select a period for the report.</p>
            </div>
            <SelectField
              label="Report Period"
              value={reportPeriod}
              onChange={setReportPeriod}
              options={["Daily", "Monthly", "Yearly", "All Time"]}
            />
          </div>
        </div>
        <div className="stats">
          <Stat label="Sales" value={money(periodSales)} icon="↗" tone="blue" foot={`${reportPeriod} sales`} />
          <Stat label="Payments" value={money(periodReceived)} icon="✓" tone="green" foot="Recorded receipts" />
          <Stat label="Purchases" value={money(periodPurchaseTotal)} icon="▣" tone="purple" foot="Purchase records" />
          <Stat label="Expenses" value={money(periodExpenseTotal)} icon="−" tone="orange" foot="Operating expenses" />
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>{reportPeriod} Business Summary</h3>
            <button className="btn light" onClick={() => window.print()}>
              Print Report
            </button>
          </div>
          <div className="report-list">
            <div><span>Total Sales</span><b>{money(periodSales)}</b></div>
            <div><span>Recorded Customer Payments</span><b>{money(periodReceived)}</b></div>
            <div><span>Purchase Total</span><b>{money(periodPurchaseTotal)}</b></div>
            <div><span>Supplier Payments in Period</span><b>{money(periodSupplierPaid)}</b></div>
            <div><span>Operating Expenses</span><b>{money(periodExpenseTotal)}</b></div>
            <div><span>All-time Customer Receivable</span><b>{money(totalReceivable)}</b></div>
            <div><span>All-time Supplier Payable</span><b>{money(totalPayable)}</b></div>
            <div><span>Cost of Goods Sold</span><b>{money(costOfGoodsSold)}</b></div>
            <div><span>Gross Profit (all time)</span><b>{money(grossProfit)}</b></div>
            <div className="report-total">
              <span>Net Profit (all time)</span>
              <b>{money(netProfit)}</b>
            </div>
          </div>
          <p className="hint">
            The period filter applies to sales, purchases, payments and
            expenses. Profit and outstanding balances shown here are
            currently all-time figures. Historical product costs may be
            estimated using the current inventory purchase price when an
            invoice has no saved unit cost.
          </p>
        </section>
        <section className="panel">
          <div className="panel-head">
            <h3>Cash and Bank Position</h3>
          </div>
          <div className="report-list">
            <div><span>Cash Received</span><b>{money(cashReceived)}</b></div>
            <div><span>Cash in Hand</span><b>{money(cashInHand)}</b></div>
            <div><span>Bank Received</span><b>{money(bankReceived)}</b></div>
            <div><span>Bank Balance</span><b>{money(bankBalance)}</b></div>
            <div><span>Card Received</span><b>{money(cardReceived)}</b></div>
            <div><span>Card Balance</span><b>{money(cardBalance)}</b></div>
          </div>
        </section>
      </>
    );
  }
  // =====================================
  // USERS AND APPROVALS
  // =====================================
  function approvalsPage() {
    const pending = invoices.filter(
      (i) => i.status === "Pending Approval"
    );
    return (
      <>
        <div className="stats one">
          <Stat
            label="Waiting for Admin"
            value={pending.length}
            icon="◷"
            tone="orange"
            foot="Submitted invoices"
          />
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Invoice Approval Queue</h3>
            <span className="pill">Admin controls</span>
          </div>
          {commonTable(
            [
              "Invoice", "Customer", "Vehicle",
              "Date", "Total", "Status", "Action"
            ],
            invoices.filter(
              (i) =>
                i.status === "Pending Approval" ||
                i.status === "Rejected"
            ),
            (i) => (
              <tr key={i.id}>
                <td>{i.id}</td>
                <td>{i.customer}</td>
                <td>{i.vehicle}</td>
                <td>{dateOf(i.date)}</td>
                <td>{money(i.total)}</td>
                <td><Status value={i.status} /></td>
                <td className="actions">
                  <button
                    className="btn success small"
                    onClick={() =>
                      setInvoices((old) =>
                        old.map((x) =>
                          x.id === i.id
                            ? { ...x, status: "Approved" }
                            : x
                        )
                      )
                    }
                  >
                    Approve
                  </button>
                  <button
                    className="btn danger small"
                    onClick={() =>
                      setInvoices((old) =>
                        old.map((x) =>
                          x.id === i.id
                            ? { ...x, status: "Rejected" }
                            : x
                        )
                      )
                    }
                  >
                    Reject
                  </button>
                </td>
              </tr>
            )
          )}
        </section>
        <div className="form-panel">
          <h3>Users & Roles</h3>
          <div className="form-grid">
            <Field label="User Name *" value={form.name || ""} onChange={(v) => updateForm("name", v)} />
            <Field label="Email" value={form.email || ""} onChange={(v) => updateForm("email", v)} />
            <SelectField
              label="Role"
              value={form.role || "Partner"}
              onChange={(v) => updateForm("role", v)}
              options={["Admin", "Partner"]}
            />
            <SelectField
              label="Status"
              value={form.status || "Active"}
              onChange={(v) => updateForm("status", v)}
              options={["Active", "Inactive"]}
            />
          </div>
          <button
            className="btn primary"
            onClick={() =>
              addRow(
                setUsers,
                {
                  name: form.name,
                  email: form.email || "",
                  role: form.role || "Partner",
                  status: form.status || "Active"
                },
                ["name"]
              )
            }
          >
            Add User
          </button>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h3>Registered Users</h3>
          </div>
          {commonTable(
            ["Name", "Email", "Role", "Status", "Action"],
            users,
            (u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.role}</td>
                <td><Status value={u.status} /></td>
                <td>{deleteButton(setUsers, u.id)}</td>
              </tr>
            )
          )}
        </section>
      </>
    );
  }
  // =====================================
  // SETTINGS
  // =====================================
  function settingsPage() {
    return (
      <>
        <section className="form-panel">
          <h3>Shop Profile</h3>
          <p className="muted">
            These details are shown in the shop profile and can later
            be printed on invoices.
          </p>
          <div className="form-grid">
            <Field label="Business Name" value={form.shopName ?? "FST Auto Care"} onChange={(v) => updateForm("shopName", v)} />
            <Field label="Email" value={form.shopEmail ?? "fstautocare@gmail.com"} onChange={(v) => updateForm("shopEmail", v)} />
            <Field label="Phone" value={form.shopPhone ?? "03074865575"} onChange={(v) => updateForm("shopPhone", v)} />
            <Field label="Address" value={form.shopAddress ?? "Mianwali, Pakistan"} onChange={(v) => updateForm("shopAddress", v)} />
            <SelectField
              label="Currency"
              value={form.currency ?? "PKR (Rs.)"}
              onChange={(v) => updateForm("currency", v)}
              options={["PKR (Rs.)"]}
            />
          </div>
          <button
            className="btn primary"
            onClick={() =>
              flash("Settings preview saved only for this screen.")
            }
          >
            Save Settings
          </button>
        </section>
        <section className="panel">
          <h3>Backup & Data</h3>
          <p className="muted">
            Export current browser records as a JSON backup file.
          </p>
          <button
            className="btn light"
            onClick={() => {
              const data = {
                products,
                customers,
                vehicles,
                suppliers,
                purchases,
                expenses,
                invoices,
                payments,
                supplierPayments,
                users
              };
              const blob = new Blob(
                [JSON.stringify(data, null, 2)],
                { type: "application/json" }
              );
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `oilcare-backup-${today}.json`;
              a.click();
              URL.revokeObjectURL(url);
              flash("Backup file downloaded.");
            }}
          >
            Download JSON Backup
          </button>
          <p className="hint">
            This backup contains records currently stored in this
            browser. Keep a copy of your backup in a safe place.
          </p>
        </section>
      </>
    );
  }
  // =====================================
  // PAGE SELECTION
  // =====================================
  function content() {
    switch (page) {
      case "Dashboard":
        return dashboard();
      case "Sales / Billing":
        return billingPage();
      case "Stock / Inventory":
        return inventory();
      case "Customers":
        return customersPage();
      case "Vehicles":
        return vehiclesPage();
      case "Purchases":
        return purchasesPage();
      case "Suppliers":
        return suppliersPage();
      case "Accounts":
        return accountsPage();
      case "Expenses":
        return expensesPage();
      case "Reports":
        return reportsPage();
      case "Users & Approvals":
        return approvalsPage();
      case "Settings":
        return settingsPage();
      default:
        return dashboard();
    }
  }
  if (!allLoaded) {
    return (
      <div className="app-shell">
        <main className="main-area">
          <div className="page-content">
            Loading saved OilCare data...
          </div>
        </main>
      </div>
    );
  }
  // =====================================
// PIN SETUP / UNLOCK SCREEN
// =====================================
if (!isUnlocked) {
  const isFirstTime = !savedPin;
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f3f6fb",
        padding: "20px"
      }}
    >
      <form
        onSubmit={isFirstTime ? setupAdminPin : unlockAdmin}
        style={{
          background: "#ffffff",
          width: "100%",
          maxWidth: "380px",
          padding: "35px",
          borderRadius: "16px",
          boxShadow: "0 10px 35px rgba(0,0,0,0.08)",
          textAlign: "center"
        }}
      >
        <div
          style={{
            width: "60px",
            height: "60px",
            margin: "0 auto 15px",
            borderRadius: "15px",
            background: "#eaf1ff",
            color: "#2d78ee",
            display: "grid",
            placeItems: "center",
            fontSize: "24px",
            fontWeight: "bold"
          }}
        >
          OC
        </div>
        <h2 style={{ marginBottom: "8px" }}>OilCare POS</h2>
        <p style={{ color: "#718096", marginBottom: "25px" }}>
          {isFirstTime
            ? "Create your 4-digit Admin PIN"
            : "Enter your Admin PIN to continue"}
        </p>
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          placeholder="Enter 4-digit PIN"
          value={pinInput}
          onChange={(e) =>
            setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
          }
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "14px",
            textAlign: "center",
            fontSize: "22px",
            letterSpacing: "10px",
            border: "1px solid #dce3ed",
            borderRadius: "9px",
            marginBottom: "15px"
          }}
        />
        {isFirstTime && (
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            placeholder="Confirm 4-digit PIN"
            value={confirmPin}
            onChange={(e) =>
              setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))
            }
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "14px",
              textAlign: "center",
              fontSize: "22px",
              letterSpacing: "10px",
              border: "1px solid #dce3ed",
              borderRadius: "9px",
              marginBottom: "15px"
            }}
          />
        )}
        {pinError && (
          <p style={{ color: "#dc3545", fontSize: "13px" }}>
            {pinError}
          </p>
        )}
        <button
          type="submit"
          className="btn primary full"
          style={{ width: "100%", padding: "13px" }}
        >
          {isFirstTime ? "Set PIN & Continue" : "Unlock Software"}
        </button>
      </form>
    </div>
  );
}
  const pageTitle =
    page === "Sales / Billing" ? "Create Invoice" : page;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">OC</div>
          <div>
            <b>OilCare</b>
            <small>WORKSHOP MANAGEMENT</small>
          </div>
        </div>
        <div className="shop-chip">
          <span className="online-dot" />
          <div>
            <b>FS T Auto Care</b>
            <small>Shop workspace</small>
          </div>
        </div>
        {navGroups.map((group) => (
          <div className="nav-group" key={group.heading}>
            <small className="nav-heading">{group.heading}</small>
            {group.items.map((item) => (
              <button
                key={item}
                className={`nav-item ${page === item ? "active" : ""}`}
                onClick={() => {
                  setPage(item);
                  setSearch("");
                  resetForm();
                }}
              >
                <span className="nav-icon">
                  {({
                    "Dashboard": "▦",
                    "Sales / Billing": "＋",
                    "Purchases": "⇩",
                    "Stock / Inventory": "▣",
                    "Customers": "♙",
                    "Vehicles": "▤",
                    "Suppliers": "♧",
                    "Accounts": "◈",
                    "Expenses": "−",
                    "Reports": "▥",
                    "Users & Approvals": "♧",
                    "Settings": "⚙"
                  })[item]}
                </span>
                {item}
                {item === "Users & Approvals" && (
                  <em>
                    {
                      invoices.filter(
                        (i) => i.status === "Pending Approval"
                      ).length
                    }
                  </em>
                )}
              </button>
            ))}
          </div>
        ))}
        <div className="sidebar-bottom">
          <button
            type="button"
            className="admin-avatar profile-trigger"
            title="Open profile menu"
            onClick={() => openProfileMenu("sidebar")}
          >
            A
          </button>
          <div className="sidebar-admin-info">
            <b>Shop Admin</b>
            <small>Administrator</small>
          </div>
          <button
            type="button"
            className="more"
            title="More account options"
            aria-label="Open account menu"
            aria-expanded={menuOpen && menuAnchor === "sidebar"}
            onClick={() => openProfileMenu("sidebar")}
          >
            •••
          </button>
          {menuOpen && menuAnchor === "sidebar" && (
            <div className="profile-dropdown sidebar-dropdown">
              <button type="button" onClick={openMyProfile}>My Profile</button>
              <button type="button" onClick={openAccountSettings}>Account Settings</button>
              <button type="button" onClick={openChangePin}>Change PIN</button>
              <div className="profile-menu-divider" />
              <button type="button" className="logout-option" onClick={lockAdmin}>
                Lock / Logout
              </button>
            </div>
          )}
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="crumb">OilCare</span>
            <span className="crumb-sep">/</span>
            <b>{pageTitle}</b>
          </div>
          <div className="top-actions">
            <span className="today-label">Today · {today}</span>
            <button className="icon-button" title="Notifications">♧</button>
            <div className="top-user-wrap">
              <button
                type="button"
                className="top-user profile-trigger"
                title="Open profile menu"
                aria-label="Open profile menu"
                aria-expanded={menuOpen && menuAnchor === "top"}
                onClick={() => openProfileMenu("top")}
              >
                A
              </button>
              {menuOpen && menuAnchor === "top" && (
                <div className="profile-dropdown top-dropdown">
                  <button type="button" onClick={openMyProfile}>My Profile</button>
                  <button type="button" onClick={openAccountSettings}>Account Settings</button>
                  <button type="button" onClick={openChangePin}>Change PIN</button>
                  <div className="profile-menu-divider" />
                  <button type="button" className="logout-option" onClick={lockAdmin}>
                    Lock / Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <h1>{pageTitle}</h1>
              <p>Manage your workshop operations in one place.</p>
            </div>
            {page !== "Dashboard" && page !== "Sales / Billing" && (
              <span className="pill">OilCare POS</span>
            )}
          </div>
          {notice && <div className="notice">{notice}</div>}
          {content()}
          <footer>
            OilCare POS · Workshop Management
            <span>
              Offline browser storage enabled · Cloud sync configured
            </span>
          </footer>
        </div>
      </main>

      {profileOpen && (
        <div className="account-modal-backdrop" onClick={() => setProfileOpen(false)}>
          <section
            className="account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              aria-label="Close profile"
              onClick={() => setProfileOpen(false)}
            >
              ×
            </button>
            <div className="profile-modal-avatar">A</div>
            <h2 id="profile-modal-title">My Profile</h2>
            <p className="profile-modal-subtitle">OilCare POS administrator account</p>
            <div className="profile-detail-row">
              <span>Name</span><b>Shop Admin</b>
            </div>
            <div className="profile-detail-row">
              <span>Role</span><b>Administrator</b>
            </div>
            <div className="profile-detail-row">
              <span>Email</span><b>fstautocare@gmail.com</b>
            </div>
            <button type="button" className="btn primary full" onClick={() => {
              setProfileOpen(false);
              setPage("Settings");
            }}>
              Open Account Settings
            </button>
          </section>
        </div>
      )}

      {changePinOpen && (
        <div className="account-modal-backdrop" onClick={() => setChangePinOpen(false)}>
          <form
            className="account-modal change-pin-modal"
            onSubmit={changeAdminPin}
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-pin-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              aria-label="Close change PIN"
              onClick={() => setChangePinOpen(false)}
            >
              ×
            </button>
            <h2 id="change-pin-title">Change Admin PIN</h2>
            <p className="profile-modal-subtitle">Enter your current PIN and choose a new 4-digit PIN.</p>
            <label className="pin-field">
              <span>Current PIN</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Current 4-digit PIN"
              />
            </label>
            <label className="pin-field">
              <span>New PIN</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="New 4-digit PIN"
              />
            </label>
            <label className="pin-field">
              <span>Confirm New PIN</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                value={confirmNewPinInput}
                onChange={(e) => setConfirmNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Confirm new PIN"
              />
            </label>
            <button type="submit" className="btn primary full">Save New PIN</button>
          </form>
        </div>
      )}
    </div>
  );
}
// =====================================
// SUPPLIER SETTLEMENT COMPONENT
// =====================================
function SupplierSettlement({
  purchases,
  supplierPayments,
  setSupplierPayments,
  setPurchases,
  flash,
  today,
  money,
  paymentStatus
}) {
  const [purchaseId, setPurchaseId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const selectedPurchase = purchases.find(
    (p) => String(p.id) === String(purchaseId)
  );
  const purchaseTotal = selectedPurchase
    ? Number(selectedPurchase.total_amount) ||
      Number(selectedPurchase.qty) * Number(selectedPurchase.cost)
    : 0;
  const outstanding = selectedPurchase
    ? Math.max(0, purchaseTotal - Number(selectedPurchase.paid || 0))
    : 0;
  function recordSupplierPayment() {
    const value = Number(amount);
    if (!selectedPurchase || !Number.isFinite(value) || value <= 0) {
      return flash("Select a purchase and enter a valid payment amount.");
    }
    if (value > outstanding) {
      return flash("Payment cannot exceed supplier outstanding balance.");
    }
    const id = makeId("supplier-payment");
    const newPaid = Number(selectedPurchase.paid || 0) + value;
    const payment = {
      id,
      client_id: id,
      purchase: selectedPurchase.id,
      purchase_id: selectedPurchase.id,
      supplier: selectedPurchase.supplier || "-",
      amount: value,
      method,
      payment_method: method,
      date,
      payment_date: date,
      reference_number: reference,
      notes
    };
    setSupplierPayments((old) => [payment, ...old]);
    setPurchases((old) =>
      old.map((p) =>
        p.id === selectedPurchase.id
          ? {
              ...p,
              paid: newPaid,
              paid_amount: newPaid,
              // Keep initial payment separate from later payments.
              initial_paid:
                p.initial_paid !== undefined
                  ? p.initial_paid
                  : p.initial_paid_amount !== undefined
                    ? p.initial_paid_amount
                    : Math.max(
                        0,
                        Number(p.paid || 0) -
                          supplierPayments
                            .filter(
                              (sp) =>
                                String(sp.purchase || sp.purchase_id) ===
                                String(p.id)
                            )
                            .reduce(
                              (sum, sp) => sum + Number(sp.amount || 0),
                              0
                            )
                      ),
              payment_status: paymentStatus(newPaid, purchaseTotal)
            }
          : p
      )
    );
    setPurchaseId("");
    setAmount("");
    setMethod("Cash");
    setDate(today);
    setReference("");
    setNotes("");
    flash("Supplier payment recorded successfully.");
  }
  return (
    <div className="form-panel">
      <h3>Pay Supplier / Settle Purchase</h3>
      <div className="form-grid">
        <label className="field">
          <span>Select Purchase *</span>
          <select
            value={purchaseId}
            onChange={(e) => setPurchaseId(e.target.value)}
          >
            <option value="">Select Purchase</option>
            {purchases
              .filter((p) => {
                const total = Number(p.total_amount) ||
                  Number(p.qty) * Number(p.cost);
                return Number(p.paid || 0) < total;
              })
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.supplier} · {p.product} · {p.id}
                </option>
              ))}
          </select>
        </label>
        <Field
          label="Purchase Total"
          value={money(purchaseTotal)}
          onChange={() => {}}
        />
        <Field
          label="Outstanding Balance"
          value={money(outstanding)}
          onChange={() => {}}
        />
        <Field
          label="Payment Amount (Rs.) *"
          type="number"
          value={amount}
          onChange={setAmount}
        />
        <SelectField
          label="Payment Method"
          value={method}
          onChange={setMethod}
          options={["Cash", "Bank Transfer", "Card", "Other"]}
        />
        <Field
          label="Payment Date"
          type="date"
          value={date}
          onChange={setDate}
        />
        <Field
          label="Reference Number"
          value={reference}
          onChange={setReference}
        />
        <Field
          label="Notes"
          value={notes}
          onChange={setNotes}
        />
      </div>
      <button className="btn primary" onClick={recordSupplierPayment}>
        Record Supplier Payment
      </button>
      <p className="hint">
        Each supplier payment is linked to its purchase. The original
        purchase payment remains separate from later settlements.
      </p>
    </div>
  );
}
// =====================================
// REUSABLE UI COMPONENTS
// =====================================
function Stat({ label, value, icon, tone, foot }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}
function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = ""
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function SelectField({ label, value, onChange, options }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">
          Select {label.replace(" *", "")}
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
function Search({ value, setValue }) {
  return (
    <input
      className="search"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      placeholder="Search records..."
    />
  );
}
function Status({ value }) {
  const c =
    value === "Paid" ||
    value === "Approved" ||
    value === "Active" ||
    value === "In Stock"
      ? "good"
      : value === "Rejected" ||
          value === "Out of Stock" ||
          value === "Inactive"
        ? "bad"
        : "wait";
  return <span className={`status ${c}`}>{value}</span>;
}
export default App;
