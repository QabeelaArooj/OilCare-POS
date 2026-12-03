export const number = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export const money = (n, currencyLabel = "PKR (Rs.)") => {
  const symbol = currencyLabel.includes("$") ? "$" : "Rs.";
  return `${symbol} ${number(n).toLocaleString("en-PK", {
    maximumFractionDigits: 2
  })}`;
};

export const getToday = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
};

export const dateOf = (value) => {
  if (!value) return "";
  return String(value).slice(0, 10);
};

export const paymentStatus = (paid, total) => {
  if (number(paid) <= 0) return "Unpaid";
  if (number(paid) >= number(total)) return "Paid";
  return "Partially Paid";
};

export const methodType = (method) => {
  const value = String(method || "Cash").toLowerCase();
  if (value.includes("bank") || value.includes("transfer") || value.includes("online") || value.includes("jazzcash") || value.includes("easypaisa")) {
    return "bank";
  }
  if (value.includes("card")) return "card";
  return "cash";
};

export const DATE_FILTER_OPTIONS = [
  "This Month",
  "This Quarter",
  "This Year",
  "Last Month",
  "Last Quarter",
  "Last Year",
  "Custom Date Range",
  "All Time"
];

function fmtDate(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

export function resolveDateRange(filterName, customFrom = "", customTo = "") {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const q = Math.floor(m / 3);

  switch (filterName) {
    case "Today":
    case "Daily": {
      const t = fmtDate(now);
      return { from: t, to: t };
    }
    case "This Month":
    case "Monthly": {
      return {
        from: fmtDate(new Date(y, m, 1)),
        to: fmtDate(new Date(y, m + 1, 0))
      };
    }
    case "Last Month": {
      return {
        from: fmtDate(new Date(y, m - 1, 1)),
        to: fmtDate(new Date(y, m, 0))
      };
    }
    case "This Quarter": {
      return {
        from: fmtDate(new Date(y, q * 3, 1)),
        to: fmtDate(new Date(y, q * 3 + 3, 0))
      };
    }
    case "Last Quarter": {
      return {
        from: fmtDate(new Date(y, (q - 1) * 3, 1)),
        to: fmtDate(new Date(y, q * 3, 0))
      };
    }
    case "This Year":
    case "Yearly": {
      return {
        from: `${y}-01-01`,
        to: `${y}-12-31`
      };
    }
    case "Last Year": {
      return {
        from: `${y - 1}-01-01`,
        to: `${y - 1}-12-31`
      };
    }
    case "Custom Date Range": {
      return {
        from: customFrom || "1900-01-01",
        to: customTo || "2999-12-31"
      };
    }
    case "All Time":
    default:
      return { from: "", to: "" };
  }
}

export function isDateInRange(value, filterName, customFrom = "", customTo = "") {
  if (!filterName || filterName === "All Time") return true;
  const d = dateOf(value);
  if (!d) return false;
  const { from, to } = resolveDateRange(filterName, customFrom, customTo);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export const OPERATING_INCOME_TYPES = ["Used Oil Sale", "Scrap Sale", "Other Income"];
export const NON_REVENUE_INCOME_TYPES = ["Investment Received", "Loan Received"];

/**
 * Compute full accounting metrics with strict separation of:
 * - Sales revenue
 * - Operating Other Income (Used Oil Sale, Scrap Sale, Other Income)
 * - Investment Received (equity)
 * - Loan Received & Repayments (liability — NEVER counted in sales or profit!)
 */
export function computeFinancialSnapshot({
  products = [],
  purchases = [],
  invoices = [],
  payments = [],
  supplierPayments = [],
  expenses = [],
  otherIncome = [],
  loans = [],
  loanInstallments = [],
  dateFilter = "All Time",
  customFrom = "",
  customTo = ""
}) {
  const activeInvoices = invoices.filter(
    (i) => i.status !== "Draft" && i.status !== "Rejected"
  );

  // All-time balance sheet positions (cards)
  const allSales = activeInvoices.reduce((s, i) => s + number(i.total ?? i.total_amount), 0);
  const allInvoicePaid = activeInvoices.reduce((s, i) => s + number(i.paid ?? i.paid_amount), 0);
  const receivables = Math.max(0, allSales - allInvoicePaid);

  const payables = purchases.reduce((sum, p) => {
    const total = number(p.total_amount) || number(p.qty) * number(p.cost);
    return sum + Math.max(0, total - number(p.paid ?? p.paid_amount));
  }, 0);

  const stockValue = products.reduce(
    (sum, p) => sum + Math.max(0, number(p.qty)) * Math.max(0, number(p.buy)),
    0
  );

  const loansLiability = loans.reduce(
    (sum, l) => sum + Math.max(0, number(l.remainingAmount ?? l.remaining_amount ?? l.amount)),
    0
  );

  // Build normalized cash/bank/card flows (all-time for balances, period-filtered for cash flow report)
  const buildCashFlows = (filter, from, to) => {
    const inflows = [];
    const outflows = [];

    // 1. Customer payments + legacy invoice payments without payment rows
    payments.forEach((p) => {
      const d = p.date || p.payment_date;
      if (!isDateInRange(d, filter, from, to)) return;
      inflows.push({
        source: "Customer Payment",
        amount: number(p.amount),
        method: p.method || p.payment_method || "Cash",
        date: d
      });
    });

    activeInvoices.forEach((inv) => {
      const d = inv.date || inv.invoice_date;
      if (!isDateInRange(d, filter, from, to)) return;
      const recorded = payments
        .filter((p) => String(p.invoice || p.invoice_id) === String(inv.id))
        .reduce((s, p) => s + number(p.amount), 0);
      const legacy = Math.max(0, number(inv.paid ?? inv.paid_amount) - recorded);
      if (legacy > 0) {
        inflows.push({
          source: "Sales Receipt",
          amount: legacy,
          method: inv.paymentMethod || inv.payment_method || "Cash",
          date: d
        });
      }
    });

    // 2. Other Income (Operating other income + Investment Received + Loan Received recorded in Other Income)
    otherIncome.forEach((inc) => {
      const d = inc.date || inc.income_date;
      if (!isDateInRange(d, filter, from, to)) return;
      const t = inc.incomeType || inc.income_type || "Other Income";
      inflows.push({
        source: t,
        amount: number(inc.amount),
        method: inc.method || inc.payment_method || "Cash",
        date: d
      });
    });

    // 3. Direct Loans received (avoid double counting if loan also created a linked otherIncome entry)
    loans.forEach((l) => {
      if (l.linkedOtherIncomeId) return;
      const d = l.date || l.received_date;
      if (!isDateInRange(d, filter, from, to)) return;
      inflows.push({
        source: "Loan Received",
        amount: number(l.amount ?? l.loan_amount),
        method: l.method || l.payment_method || "Cash",
        date: d
      });
    });

    // 4. Supplier payments (initial + settlements)
    purchases.forEach((p) => {
      const d = p.date || p.purchase_date;
      if (!isDateInRange(d, filter, from, to)) return;
      const history = supplierPayments
        .filter((sp) => String(sp.purchase || sp.purchase_id) === String(p.id))
        .reduce((sum, sp) => sum + number(sp.amount), 0);
      const initial =
        p.initial_paid !== undefined
          ? number(p.initial_paid)
          : p.initial_paid_amount !== undefined
            ? number(p.initial_paid_amount)
            : Math.max(0, number(p.paid ?? p.paid_amount) - history);
      if (initial > 0) {
        outflows.push({
          source: "Supplier Payment",
          amount: initial,
          method: p.payment_method || "Cash",
          date: d
        });
      }
    });

    supplierPayments.forEach((sp) => {
      const d = sp.date || sp.payment_date;
      if (!isDateInRange(d, filter, from, to)) return;
      outflows.push({
        source: "Supplier Payment",
        amount: number(sp.amount),
        method: sp.method || sp.payment_method || "Cash",
        date: d
      });
    });

    // 5. Expenses
    expenses.forEach((e) => {
      const d = e.date || e.expense_date;
      if (!isDateInRange(d, filter, from, to)) return;
      outflows.push({
        source: "Expense",
        amount: number(e.amount),
        method: e.method || e.payment_method || "Cash",
        date: d
      });
    });

    // 6. Loan repayments (principal + interest)
    loanInstallments.forEach((inst) => {
      const paidAmt = number(inst.paidAmount ?? inst.paid_amount);
      const interestAmt = number(inst.interestAmount ?? inst.interest_amount);
      if (paidAmt <= 0 && interestAmt <= 0) return;
      const d = inst.paidDate || inst.paid_date || inst.dueDate || inst.due_date;
      if (!isDateInRange(d, filter, from, to)) return;
      if (paidAmt > 0) {
        outflows.push({
          source: "Loan Repayment",
          amount: paidAmt,
          method: inst.method || inst.payment_method || "Cash",
          date: d
        });
      }
      if (interestAmt > 0) {
        outflows.push({
          source: "Loan Interest",
          amount: interestAmt,
          method: inst.method || inst.payment_method || "Cash",
          date: d
        });
      }
    });

    const sumByMethod = (list, type) =>
      list.filter((x) => methodType(x.method) === type).reduce((s, x) => s + x.amount, 0);

    return {
      inflows,
      outflows,
      cashIn: sumByMethod(inflows, "cash"),
      bankIn: sumByMethod(inflows, "bank"),
      cardIn: sumByMethod(inflows, "card"),
      cashOut: sumByMethod(outflows, "cash"),
      bankOut: sumByMethod(outflows, "bank"),
      cardOut: sumByMethod(outflows, "card")
    };
  };

  // All-time cash/bank/card balances
  const allFlows = buildCashFlows("All Time", "", "");
  const cashInHand = allFlows.cashIn - allFlows.cashOut;
  const bankBalance = allFlows.bankIn - allFlows.bankOut;
  const cardBalance = allFlows.cardIn - allFlows.cardOut;

  // Period-filtered P&L & Cash Flow
  const periodInvoices = activeInvoices.filter((i) =>
    isDateInRange(i.date || i.invoice_date, dateFilter, customFrom, customTo)
  );
  const periodPurchases = purchases.filter((p) =>
    isDateInRange(p.date || p.purchase_date, dateFilter, customFrom, customTo)
  );
  const periodExpenses = expenses.filter((e) =>
    isDateInRange(e.date || e.expense_date, dateFilter, customFrom, customTo)
  );
  const periodOtherIncome = otherIncome.filter((inc) =>
    isDateInRange(inc.date || inc.income_date, dateFilter, customFrom, customTo)
  );
  const periodLoans = loans.filter((l) =>
    isDateInRange(l.date || l.received_date, dateFilter, customFrom, customTo)
  );
  const periodInstallments = loanInstallments.filter((inst) =>
    isDateInRange(inst.paidDate || inst.paid_date, dateFilter, customFrom, customTo)
  );

  const periodSales = periodInvoices.reduce((s, i) => s + number(i.total ?? i.total_amount), 0);
  const periodPurchaseTotal = periodPurchases.reduce(
    (s, p) => s + (number(p.total_amount) || number(p.qty) * number(p.cost)),
    0
  );
  const periodExpenseTotal = periodExpenses.reduce((s, e) => s + number(e.amount), 0);

  let periodCogs = 0;
  periodInvoices.forEach((inv) => {
    (inv.items || []).forEach((item) => {
      let unitCost = number(item.unit_cost ?? item.cost);
      if (unitCost <= 0) {
        const prod = products.find(
          (p) =>
            String(p.id) === String(item.product_id) ||
            String(p.client_id) === String(item.product_client_id) ||
            p.name === item.product
        );
        unitCost = number(prod?.buy);
      }
      periodCogs += number(item.qty ?? item.quantity ?? 1) * unitCost;
    });
  });

  // Operating Other Income (Used Oil Sale, Scrap Sale, Other Income) - separate from regular Sales, NOT loans/investments!
  const operatingOtherIncome = periodOtherIncome
    .filter((i) => OPERATING_INCOME_TYPES.includes(i.incomeType || i.income_type || "Other Income"))
    .reduce((s, i) => s + number(i.amount), 0);

  const investmentReceived = periodOtherIncome
    .filter((i) => (i.incomeType || i.income_type) === "Investment Received")
    .reduce((s, i) => s + number(i.amount), 0);

  // Loan received can come from Loans module or Other Income "Loan Received"
  const loanFromOtherIncome = periodOtherIncome
    .filter((i) => (i.incomeType || i.income_type) === "Loan Received")
    .reduce((s, i) => s + number(i.amount), 0);
  const loanFromModule = periodLoans
    .filter((l) => !l.linkedOtherIncomeId)
    .reduce((s, l) => s + number(l.amount ?? l.loan_amount), 0);
  const loanReceived = loanFromOtherIncome + loanFromModule;

  const loanRepayments = periodInstallments.reduce(
    (s, inst) => s + number(inst.paidAmount ?? inst.paid_amount),
    0
  );
  const loanInterestExpense = periodInstallments.reduce(
    (s, inst) => s + number(inst.interestAmount ?? inst.interest_amount),
    0
  );

  const grossProfit = periodSales - periodCogs;
  const totalOperatingExpenses = periodExpenseTotal + loanInterestExpense;
  // Net Business Profit = Gross Profit + Operating Other Income - Operating Expenses (excludes Loans & Investments!)
  const netProfit = grossProfit + operatingOtherIncome - totalOperatingExpenses;

  const periodFlows = buildCashFlows(dateFilter, customFrom, customTo);
  const salesReceipts = periodFlows.inflows
    .filter((x) => x.source === "Customer Payment" || x.source === "Sales Receipt")
    .reduce((s, x) => s + x.amount, 0);
  const supplierPaymentsOut = periodFlows.outflows
    .filter((x) => x.source === "Supplier Payment")
    .reduce((s, x) => s + x.amount, 0);

  return {
    // 5 Dashboard Cards (live balance sheet positions)
    payables,
    receivables,
    stockValue,
    cashInHand,
    loansLiability,
    // Bank & Card
    bankBalance,
    cardBalance,
    // Period P&L
    periodSales,
    periodPurchases: periodPurchaseTotal,
    periodExpenses: totalOperatingExpenses,
    operatingOtherIncome,
    periodCogs,
    grossProfit,
    netProfit,
    // Period Cash Flow
    salesReceipts,
    investmentReceived,
    loanReceived,
    supplierPaymentsOut,
    loanRepayments,
    loanInterestExpense,
    // Filtered records for drill-down
    periodInvoices,
    periodPurchasesRecords: periodPurchases,
    periodExpensesRecords: periodExpenses,
    periodOtherIncomeRecords: periodOtherIncome
  };
}

/**
 * Build chart buckets for the selected date range (Sales, Purchases, Expenses, Profit)
 */
export function buildChartBuckets({
  invoices = [],
  purchases = [],
  expenses = [],
  products = [],
  otherIncome = [],
  dateFilter = "This Year",
  customFrom = "",
  customTo = ""
}) {
  const { from, to } = resolveDateRange(dateFilter, customFrom, customTo);
  const activeInvoices = invoices.filter(
    (i) =>
      i.status !== "Draft" &&
      i.status !== "Rejected" &&
      isDateInRange(i.date || i.invoice_date, dateFilter, customFrom, customTo)
  );
  const filtPurchases = purchases.filter((p) =>
    isDateInRange(p.date || p.purchase_date, dateFilter, customFrom, customTo)
  );
  const filtExpenses = expenses.filter((e) =>
    isDateInRange(e.date || e.expense_date, dateFilter, customFrom, customTo)
  );
  const filtOtherInc = otherIncome.filter(
    (inc) =>
      OPERATING_INCOME_TYPES.includes(inc.incomeType || inc.income_type || "Other Income") &&
      isDateInRange(inc.date || inc.income_date, dateFilter, customFrom, customTo)
  );

  // Determine granularity: daily if span <= 45 days, else monthly
  const useDaily = (() => {
    if (!from || !to) return false;
    const diffDays = (new Date(to) - new Date(from)) / 86400000;
    return diffDays <= 45;
  })();

  const bucketsMap = new Map();
  const ensureBucket = (key, label) => {
    if (!bucketsMap.has(key)) {
      bucketsMap.set(key, { key, label, sales: 0, purchases: 0, expenses: 0, cogs: 0, otherIncome: 0, profit: 0 });
    }
    return bucketsMap.get(key);
  };

  if (useDaily && from && to) {
    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const k = fmtDate(d);
      ensureBucket(k, `${d.getDate()}/${d.getMonth() + 1}`);
    }
  } else if (dateFilter === "This Quarter" || dateFilter === "Last Quarter") {
    const start = new Date(`${from}T00:00:00`);
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    for (let i = 0; i < 3; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      ensureBucket(k, `${monthNames[d.getMonth()]} ${d.getFullYear()}`);
    }
  } else if (dateFilter === "This Year" || dateFilter === "Last Year") {
    const year = Number((from || getToday()).slice(0, 4));
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    for (let m = 0; m < 12; m++) {
      const k = `${year}-${String(m + 1).padStart(2, "0")}`;
      ensureBucket(k, monthNames[m]);
    }
  }

  const getKey = (dateStr) => {
    const d = dateOf(dateStr);
    if (!d) return "unknown";
    return useDaily ? d : d.slice(0, 7);
  };

  activeInvoices.forEach((inv) => {
    const k = getKey(inv.date || inv.invoice_date);
    const b = ensureBucket(k, k);
    b.sales += number(inv.total ?? inv.total_amount);
    (inv.items || []).forEach((item) => {
      let unitCost = number(item.unit_cost ?? item.cost);
      if (unitCost <= 0) {
        const prod = products.find((p) => String(p.id) === String(item.product_id) || p.name === item.product);
        unitCost = number(prod?.buy);
      }
      b.cogs += number(item.qty ?? item.quantity ?? 1) * unitCost;
    });
  });

  filtPurchases.forEach((p) => {
    const k = getKey(p.date || p.purchase_date);
    const b = ensureBucket(k, k);
    b.purchases += number(p.total_amount) || number(p.qty) * number(p.cost);
  });

  filtExpenses.forEach((e) => {
    const k = getKey(e.date || e.expense_date);
    const b = ensureBucket(k, k);
    b.expenses += number(e.amount);
  });

  filtOtherInc.forEach((inc) => {
    const k = getKey(inc.date || inc.income_date);
    const b = ensureBucket(k, k);
    b.otherIncome += number(inc.amount);
  });

  return Array.from(bucketsMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => ({
      ...b,
      profit: b.sales - b.cogs + b.otherIncome - b.expenses
    }));
}
