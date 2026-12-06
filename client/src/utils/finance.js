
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
  return "Partial";
};

export const methodType = (method) => {
  const value = String(method || "Cash").toLowerCase();

  if (
    value.includes("bank") ||
    value.includes("transfer") ||
    value.includes("online") ||
    value.includes("jazzcash") ||
    value.includes("easypaisa")
  ) {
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

export function resolveDateRange(
  filterName,
  customFrom = "",
  customTo = ""
) {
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

export function isDateInRange(
  value,
  filterName,
  customFrom = "",
  customTo = ""
) {
  if (!filterName || filterName === "All Time") return true;

  const d = dateOf(value);
  if (!d) return false;

  const { from, to } = resolveDateRange(
    filterName,
    customFrom,
    customTo
  );

  if (from && d < from) return false;
  if (to && d > to) return false;

  return true;
}

export const OPERATING_INCOME_TYPES = [
  "Used Oil Sale",
  "Scrap Sale",
  "Other Income"
];

export const NON_REVENUE_INCOME_TYPES = [
  "Investment Received",
  "Loan Received"
];

/**
 * Complete financial snapshot:
 * - Sales revenue
 * - Purchases
 * - Expenses
 * - Operating other income
 * - Loans and investments
 * - Cash, bank and card balances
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
  customTo = "",
  includeHistorical = false
}) {
  const activeInvoices = invoices.filter(
    (i) => i.status !== "Draft" && i.status !== "Rejected"
  );

  const currentInvoices = includeHistorical
    ? activeInvoices
    : activeInvoices.filter(
        (i) => !i.isHistorical && !i.is_historical
      );

  const currentPurchases = includeHistorical
    ? purchases
    : purchases.filter(
        (p) => !p.isHistorical && !p.is_historical
      );

  // All-time balances
  const allSales = activeInvoices.reduce(
    (s, i) => s + number(i.total ?? i.total_amount),
    0
  );

  const allInvoicePaid = activeInvoices.reduce(
    (s, i) => s + number(i.paid ?? i.paid_amount),
    0
  );

  const receivables = Math.max(0, allSales - allInvoicePaid);

  const payables = purchases.reduce((sum, p) => {
    const total =
      number(p.total_amount) ||
      number(p.qty) * number(p.cost);

    return sum + Math.max(
      0,
      total - number(p.paid ?? p.paid_amount)
    );
  }, 0);

  const stockValue = products.reduce(
    (sum, p) =>
      sum +
      Math.max(0, number(p.qty)) *
        Math.max(0, number(p.buy)),
    0
  );

  const loansLiability = loans.reduce(
    (sum, l) =>
      sum +
      Math.max(
        0,
        number(
          l.remainingAmount ??
          l.remaining_amount ??
          l.amount
        )
      ),
    0
  );

  // Build cash and bank flows.
  const buildCashFlows = (filter, from, to) => {
    const inflows = [];
    const outflows = [];

    // Customer payments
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

    // Legacy invoice payments without payment rows
    activeInvoices.forEach((inv) => {
      if (inv.isHistorical || inv.is_historical) return;

      const d = inv.date || inv.invoice_date;

      if (!isDateInRange(d, filter, from, to)) return;

      const recorded = payments
        .filter(
          (p) =>
            String(p.invoice || p.invoice_id) === String(inv.id)
        )
        .reduce((s, p) => s + number(p.amount), 0);

      const legacy = Math.max(
        0,
        number(inv.paid ?? inv.paid_amount) - recorded
      );

      if (legacy > 0) {
        inflows.push({
          source: "Sales Receipt",
          amount: legacy,
          method:
            inv.paymentMethod ||
            inv.payment_method ||
            "Cash",
          date: d
        });
      }
    });

    // Other income
    otherIncome.forEach((inc) => {
      const d = inc.date || inc.income_date;

      if (!isDateInRange(d, filter, from, to)) return;

      const t =
        inc.incomeType ||
        inc.income_type ||
        "Other Income";

      inflows.push({
        source: t,
        amount: number(inc.amount),
        method: inc.method || inc.payment_method || "Cash",
        date: d
      });
    });

    // Direct loans received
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

    // Initial supplier payments
    purchases.forEach((p) => {
      if (p.isHistorical || p.is_historical) return;

      const d = p.date || p.purchase_date;

      if (!isDateInRange(d, filter, from, to)) return;

      const history = supplierPayments
        .filter(
          (sp) =>
            String(sp.purchase || sp.purchase_id) ===
            String(p.id)
        )
        .reduce((sum, sp) => sum + number(sp.amount), 0);

      const initial =
        p.initial_paid !== undefined
          ? number(p.initial_paid)
          : p.initial_paid_amount !== undefined
            ? number(p.initial_paid_amount)
            : Math.max(
                0,
                number(p.paid ?? p.paid_amount) - history
              );

      if (initial > 0) {
        outflows.push({
          source: "Supplier Payment",
          amount: initial,
          method: p.payment_method || "Cash",
          date: d
        });
      }
    });

    // Supplier payment settlements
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

    // Expenses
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

    // Loan repayments and interest
    loanInstallments.forEach((inst) => {
      const paidAmt = number(
        inst.paidAmount ?? inst.paid_amount
      );

      const interestAmt = number(
        inst.interestAmount ?? inst.interest_amount
      );

      if (paidAmt <= 0 && interestAmt <= 0) return;

      const d =
        inst.paidDate ||
        inst.paid_date ||
        inst.dueDate ||
        inst.due_date;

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
      list
        .filter((x) => methodType(x.method) === type)
        .reduce((s, x) => s + x.amount, 0);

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

  // All-time cash balances
  const allFlows = buildCashFlows("All Time", "", "");

  const cashInHand = allFlows.cashIn - allFlows.cashOut;
  const bankBalance = allFlows.bankIn - allFlows.bankOut;
  const cardBalance = allFlows.cardIn - allFlows.cardOut;

  // Period-filtered records
  const periodInvoices = currentInvoices.filter((i) =>
    isDateInRange(
      i.date || i.invoice_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const periodPurchases = currentPurchases.filter((p) =>
    isDateInRange(
      p.date || p.purchase_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const periodExpenses = expenses.filter((e) =>
    isDateInRange(
      e.date || e.expense_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const periodOtherIncome = otherIncome.filter((inc) =>
    isDateInRange(
      inc.date || inc.income_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const periodLoans = loans.filter((l) =>
    isDateInRange(
      l.date || l.received_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const periodInstallments = loanInstallments.filter((inst) =>
    isDateInRange(
      inst.paidDate || inst.paid_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const periodSales = periodInvoices.reduce(
    (s, i) => s + number(i.total ?? i.total_amount),
    0
  );

  const periodPurchaseTotal = periodPurchases.reduce(
    (s, p) =>
      s +
      (number(p.total_amount) ||
        number(p.qty) * number(p.cost)),
    0
  );

  const periodExpenseTotal = periodExpenses.reduce(
    (s, e) => s + number(e.amount),
    0
  );

  // Cost of goods sold
  let periodCogs = 0;

  periodInvoices.forEach((inv) => {
    (inv.items || []).forEach((item) => {
      let unitCost = number(item.unit_cost ?? item.cost);

      if (unitCost <= 0) {
        const prod = products.find(
          (p) =>
            String(p.id) === String(item.product_id) ||
            String(p.client_id) ===
              String(item.product_client_id) ||
            p.name === item.product
        );

        unitCost = number(prod?.buy);
      }

      periodCogs +=
        number(item.qty ?? item.quantity ?? 1) * unitCost;
    });
  });

  // Operating other income
  const operatingOtherIncome = periodOtherIncome
    .filter((i) =>
      OPERATING_INCOME_TYPES.includes(
        i.incomeType ||
        i.income_type ||
        "Other Income"
      )
    )
    .reduce((s, i) => s + number(i.amount), 0);

  const investmentReceived = periodOtherIncome
    .filter(
      (i) =>
        (i.incomeType || i.income_type) ===
        "Investment Received"
    )
    .reduce((s, i) => s + number(i.amount), 0);

  // Loan received
  const loanFromOtherIncome = periodOtherIncome
    .filter(
      (i) =>
        (i.incomeType || i.income_type) === "Loan Received"
    )
    .reduce((s, i) => s + number(i.amount), 0);

  const loanFromModule = periodLoans
    .filter((l) => !l.linkedOtherIncomeId)
    .reduce(
      (s, l) => s + number(l.amount ?? l.loan_amount),
      0
    );

  const loanReceived = loanFromOtherIncome + loanFromModule;

  const loanRepayments = periodInstallments.reduce(
    (s, inst) =>
      s + number(inst.paidAmount ?? inst.paid_amount),
    0
  );

  const loanInterestExpense = periodInstallments.reduce(
    (s, inst) =>
      s + number(inst.interestAmount ?? inst.interest_amount),
    0
  );

  const grossProfit = periodSales - periodCogs;

  const totalOperatingExpenses =
    periodExpenseTotal + loanInterestExpense;

  const netProfit =
    grossProfit +
    operatingOtherIncome -
    totalOperatingExpenses;

  const periodFlows = buildCashFlows(
    dateFilter,
    customFrom,
    customTo
  );

  const salesReceipts = periodFlows.inflows
    .filter(
      (x) =>
        x.source === "Customer Payment" ||
        x.source === "Sales Receipt"
    )
    .reduce((s, x) => s + x.amount, 0);

  const supplierPaymentsOut = periodFlows.outflows
    .filter((x) => x.source === "Supplier Payment")
    .reduce((s, x) => s + x.amount, 0);

  return {
    payables,
    receivables,
    stockValue,
    cashInHand,
    loansLiability,

    bankBalance,
    cardBalance,

    periodSales,
    periodPurchases: periodPurchaseTotal,
    periodExpenses: totalOperatingExpenses,
    operatingOtherIncome,
    periodCogs,
    grossProfit,
    netProfit,

    salesReceipts,
    investmentReceived,
    loanReceived,
    supplierPaymentsOut,
    loanRepayments,
    loanInterestExpense,

    periodInvoices,
    periodPurchasesRecords: periodPurchases,
    periodExpensesRecords: periodExpenses,
    periodOtherIncomeRecords: periodOtherIncome
  };
}

/**
 * Build financial chart buckets.
 * Kept for compatibility with other parts of the application.
 */
export function buildChartBuckets({
  invoices = [],
  purchases = [],
  expenses = [],
  products = [],
  otherIncome = [],
  dateFilter = "This Year",
  customFrom = "",
  customTo = "",
  includeHistorical = false
}) {
  const { from, to } = resolveDateRange(
    dateFilter,
    customFrom,
    customTo
  );

  const activeInvoices = invoices.filter(
    (i) =>
      i.status !== "Draft" &&
      i.status !== "Rejected" &&
      (includeHistorical ||
        (!i.isHistorical && !i.is_historical)) &&
      isDateInRange(
        i.date || i.invoice_date,
        dateFilter,
        customFrom,
        customTo
      )
  );

  const filtPurchases = purchases.filter(
    (p) =>
      (includeHistorical ||
        (!p.isHistorical && !p.is_historical)) &&
      isDateInRange(
        p.date || p.purchase_date,
        dateFilter,
        customFrom,
        customTo
      )
  );

  const filtExpenses = expenses.filter((e) =>
    isDateInRange(
      e.date || e.expense_date,
      dateFilter,
      customFrom,
      customTo
    )
  );

  const filtOtherInc = otherIncome.filter(
    (inc) =>
      OPERATING_INCOME_TYPES.includes(
        inc.incomeType ||
        inc.income_type ||
        "Other Income"
      ) &&
      isDateInRange(
        inc.date || inc.income_date,
        dateFilter,
        customFrom,
        customTo
      )
  );

  const useDaily = (() => {
    if (!from || !to) return false;

    const diffDays =
      (new Date(to) - new Date(from)) / 86400000;

    return diffDays <= 45;
  })();

  const bucketsMap = new Map();

  const ensureBucket = (key, label) => {
    if (!bucketsMap.has(key)) {
      bucketsMap.set(key, {
        key,
        label,
        sales: 0,
        purchases: 0,
        expenses: 0,
        cogs: 0,
        otherIncome: 0,
        profit: 0
      });
    }

    return bucketsMap.get(key);
  };

  if (useDaily && from && to) {
    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);

    for (
      let d = new Date(start);
      d <= end;
      d.setDate(d.getDate() + 1)
    ) {
      const k = fmtDate(d);
      ensureBucket(
        k,
        `${d.getDate()}/${d.getMonth() + 1}`
      );
    }
  } else if (
    dateFilter === "This Quarter" ||
    dateFilter === "Last Quarter"
  ) {
    const start = new Date(`${from}T00:00:00`);

    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    for (let i = 0; i < 3; i++) {
      const d = new Date(
        start.getFullYear(),
        start.getMonth() + i,
        1
      );

      const k =
        `${d.getFullYear()}-${String(
          d.getMonth() + 1
        ).padStart(2, "0")}`;

      ensureBucket(
        k,
        `${monthNames[d.getMonth()]} ${d.getFullYear()}`
      );
    }
  } else if (
    dateFilter === "This Year" ||
    dateFilter === "Last Year"
  ) {
    const year = Number(
      (from || getToday()).slice(0, 4)
    );

    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    for (let m = 0; m < 12; m++) {
      const k =
        `${year}-${String(m + 1).padStart(2, "0")}`;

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
        const prod = products.find(
          (p) =>
            String(p.id) === String(item.product_id) ||
            p.name === item.product
        );

        unitCost = number(prod?.buy);
      }

      b.cogs +=
        number(item.qty ?? item.quantity ?? 1) * unitCost;
    });
  });

  filtPurchases.forEach((p) => {
    const k = getKey(p.date || p.purchase_date);
    const b = ensureBucket(k, k);

    b.purchases +=
      number(p.total_amount) ||
      number(p.qty) * number(p.cost);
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
      profit:
        b.sales -
        b.cogs +
        b.otherIncome -
        b.expenses
    }));
}

/**
 * Independent Sales Graph:
 * This Month = daily buckets
 * This Quarter = 3 monthly buckets
 * This Year = 12 monthly buckets
 */
export function buildSalesGraphSeries(
  invoices = [],
  mode = "This Year",
  includeHistorical = false
) {
  const validInvoices = invoices.filter(
    (i) =>
      i.status !== "Draft" &&
      i.status !== "Rejected" &&
      (includeHistorical ||
        (!i.isHistorical && !i.is_historical))
  );

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const quarterStartMonth = Math.floor(month / 3) * 3;

  const buckets = [];

  if (mode === "This Month") {
    const daysInMonth = new Date(
      year,
      month + 1,
      0
    ).getDate();

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);

      buckets.push({
        key: fmtDate(d),
        label: String(day),
        sales: 0,
        count: 0
      });
    }

    validInvoices.forEach((inv) => {
      const date = dateOf(
        inv.date || inv.invoice_date
      );

      const bucket = buckets.find(
        (b) => b.key === date
      );

      if (bucket) {
        bucket.sales += number(
          inv.total ?? inv.total_amount
        );
        bucket.count += 1;
      }
    });

    return buckets;
  }

  if (mode === "This Quarter") {
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    for (let i = 0; i < 3; i++) {
      const d = new Date(
        year,
        quarterStartMonth + i,
        1
      );

      const key =
        `${d.getFullYear()}-${String(
          d.getMonth() + 1
        ).padStart(2, "0")}`;

      buckets.push({
        key,
        label: monthNames[d.getMonth()],
        sales: 0,
        count: 0
      });
    }

    validInvoices.forEach((inv) => {
      const date = dateOf(
        inv.date || inv.invoice_date
      );

      if (!date) return;

      const monthKey = date.slice(0, 7);

      const bucket = buckets.find(
        (b) => b.key === monthKey
      );

      if (bucket) {
        bucket.sales += number(
          inv.total ?? inv.total_amount
        );
        bucket.count += 1;
      }
    });

    return buckets;
  }

  // This Year: January through December.
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  for (let m = 0; m < 12; m++) {
    const key =
      `${year}-${String(m + 1).padStart(2, "0")}`;

    buckets.push({
      key,
      label: monthNames[m],
      sales: 0,
      count: 0
    });
  }

  validInvoices.forEach((inv) => {
    const date = dateOf(
      inv.date || inv.invoice_date
    );

    if (!date) return;

    const monthKey = date.slice(0, 7);

    const bucket = buckets.find(
      (b) => b.key === monthKey
    );

    if (bucket) {
      bucket.sales += number(
        inv.total ?? inv.total_amount
      );
      bucket.count += 1;
    }
  });

  return buckets;
}
