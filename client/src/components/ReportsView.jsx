import { useMemo, useState } from "react";
import {
  computeFinancialSnapshot,
  dateOf,
  isDateInRange,
  money,
  number,
  paymentStatus
} from "../utils/finance";
import { exportReportExcel, exportReportPdf } from "../utils/reportExport";
import { CommonTable, DateFilterBar, Stat, Status } from "./UI";

const REPORT_TYPES = [
  "Profit/Loss Report",
  "Sales Report",
  "Purchase Report",
  "Expense Report",
  "Customer Report",
  "Supplier/Party Report",
  "Stock Report",
  "Payment Report",
  "Outstanding Receivables",
  "Outstanding Payables"
];

export function ReportsView({
  products,
  customers = [],
  suppliers = [],
  purchases,
  invoices,
  payments,
  supplierPayments,
  expenses,
  otherIncome,
  loans,
  loanInstallments,
  settings
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const bizName = settings?.businessName || "BizManager";
  const [reportType, setReportType] = useState("Profit/Loss Report");
  const [period, setPeriod] = useState("This Month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [includeHistorical, setIncludeHistorical] = useState(false);

  const s = useMemo(
    () =>
      computeFinancialSnapshot({
        products,
        purchases,
        invoices,
        payments,
        supplierPayments,
        expenses,
        otherIncome,
        loans,
        loanInstallments,
        dateFilter: period,
        customFrom,
        customTo,
        includeHistorical
      }),
    [
      products,
      purchases,
      invoices,
      payments,
      supplierPayments,
      expenses,
      otherIncome,
      loans,
      loanInstallments,
      period,
      customFrom,
      customTo,
      includeHistorical
    ]
  );

  // Build normalized report table data for the selected reportType & period
  const reportData = useMemo(() => {
    const dateLabel =
      period === "Custom Date Range" ? `${customFrom || "..."} to ${customTo || "..."}` : period;

    switch (reportType) {
      case "Sales Report": {
        const list = invoices.filter(
          (i) =>
            i.status !== "Draft" &&
            i.status !== "Rejected" &&
            (includeHistorical || (!i.isHistorical && !i.is_historical)) &&
            isDateInRange(i.date || i.invoice_date, period, customFrom, customTo)
        );
        const tot = list.reduce((a, b) => a + number(b.total), 0);
        const pd = list.reduce((a, b) => a + number(b.paid), 0);
        return {
          title: "Sales Report",
          dateLabel,
          headers: ["Date", "Invoice #", "Type", "Customer", "Method", "Total", "Paid", "Balance", "Status"],
          rows: list.map((i) => {
            const t = number(i.total);
            const p = number(i.paid);
            return [
              dateOf(i.date),
              i.invoice_number || i.id,
              i.isHistorical ? "Previous Bill" : "Current Sale",
              i.customer || "-",
              i.paymentMethod || "Cash",
              money(t, cur),
              money(p, cur),
              money(Math.max(0, t - p), cur),
              i.payment_status || paymentStatus(p, t)
            ];
          }),
          summaryLines: [
            ["Total Invoices", String(list.length)],
            ["Total Sales Amount", money(tot, cur)],
            ["Total Paid", money(pd, cur)],
            ["Total Unpaid Balance", money(Math.max(0, tot - pd), cur)]
          ]
        };
      }

      case "Purchase Report": {
        const list = purchases.filter(
          (p) =>
            (includeHistorical || (!p.isHistorical && !p.is_historical)) &&
            isDateInRange(p.date || p.purchase_date, period, customFrom, customTo)
        );
        const tot = list.reduce((a, p) => a + (number(p.total_amount) || number(p.qty) * number(p.cost)), 0);
        const pd = list.reduce((a, p) => a + number(p.paid), 0);
        return {
          title: "Purchase Report",
          dateLabel,
          headers: ["Date", "Type", "Reference", "Supplier", "Product / Desc", "Qty", "Total", "Paid", "Balance", "Status"],
          rows: list.map((p) => {
            const t = number(p.total_amount) || number(p.qty) * number(p.cost);
            const pdAmt = number(p.paid);
            return [
              dateOf(p.date),
              p.isHistorical ? "Previous Bill" : "Purchase",
              p.reference || p.id,
              p.supplier || "-",
              p.product || "-",
              String(number(p.qty)),
              money(t, cur),
              money(pdAmt, cur),
              money(Math.max(0, t - pdAmt), cur),
              paymentStatus(pdAmt, t)
            ];
          }),
          summaryLines: [
            ["Total Purchases", String(list.length)],
            ["Total Purchase Amount", money(tot, cur)],
            ["Total Paid", money(pd, cur)],
            ["Remaining Payable", money(Math.max(0, tot - pd), cur)]
          ]
        };
      }

      case "Expense Report": {
        const list = expenses.filter((e) =>
          isDateInRange(e.date || e.expense_date, period, customFrom, customTo)
        );
        const tot = list.reduce((a, e) => a + number(e.amount), 0);
        return {
          title: "Expense Report",
          dateLabel,
          headers: ["Date", "Title", "Category", "Method", "Notes", "Amount"],
          rows: list.map((e) => [
            dateOf(e.date),
            e.title,
            e.category || "Other",
            e.method || "Cash",
            e.note || "-",
            money(e.amount, cur)
          ]),
          summaryLines: [
            ["Expense Entries", String(list.length)],
            ["Total Expenses", money(tot, cur)]
          ]
        };
      }

      case "Customer Report": {
        const rows = customers.map((c) => {
          const bills = invoices.filter(
            (i) =>
              i.status !== "Draft" &&
              i.status !== "Rejected" &&
              ((i.customerId && String(i.customerId) === String(c.id)) ||
                (i.phone && c.phone && i.phone.trim() === c.phone.trim()) ||
                (i.customer && c.name && i.customer.trim().toLowerCase() === c.name.trim().toLowerCase()))
          );
          const billed = bills.reduce((a, b) => a + number(b.total), 0);
          const paid = bills.reduce((a, b) => a + number(b.paid), 0);
          const bal = Math.max(0, billed - paid);
          return [
            c.name,
            c.phone || "-",
            String(bills.length),
            money(billed, cur),
            money(paid, cur),
            money(bal, cur),
            billed === 0 ? "Clear" : paymentStatus(paid, billed)
          ];
        });
        return {
          title: "Customer Party-Wise Report",
          dateLabel: "All Balances",
          headers: ["Customer", "Phone", "Total Bills", "Total Billed", "Total Paid", "Remaining Balance", "Status"],
          rows,
          summaryLines: [
            ["Total Customers", String(customers.length)],
            ["Total Receivables", money(s.receivables, cur)]
          ]
        };
      }

      case "Supplier/Party Report": {
        const rows = suppliers.map((sup) => {
          const bills = purchases.filter(
            (p) => String(p.supplier || "").trim().toLowerCase() === String(sup.name || "").trim().toLowerCase()
          );
          const billed = bills.reduce((a, p) => a + (number(p.total_amount) || number(p.qty) * number(p.cost)), 0);
          const paid = bills.reduce((a, p) => a + number(p.paid), 0);
          const bal = Math.max(0, billed - paid);
          return [
            sup.name,
            sup.company || "-",
            sup.phone || "-",
            String(bills.length),
            money(billed, cur),
            money(paid, cur),
            money(bal, cur),
            billed === 0 ? "Clear" : paymentStatus(paid, billed)
          ];
        });
        return {
          title: "Supplier / Party Report",
          dateLabel: "All Balances",
          headers: ["Supplier", "Company", "Phone", "Bills", "Total Billed", "Paid", "Payable", "Status"],
          rows,
          summaryLines: [
            ["Total Suppliers", String(suppliers.length)],
            ["Total Payables", money(s.payables, cur)]
          ]
        };
      }

      case "Stock Report": {
        const rows = products.map((p) => {
          const qty = number(p.qty);
          const buy = number(p.buy);
          const sale = number(p.sale);
          const status = qty === 0 ? "Out of Stock" : qty <= number(p.min) ? "Low Stock" : "In Stock";
          return [
            p.name,
            p.category || "-",
            p.sku || "-",
            String(qty),
            money(buy, cur),
            money(sale, cur),
            money(qty * buy, cur),
            status
          ];
        });
        return {
          title: "Stock / Inventory Report",
          dateLabel: "Current Snapshot",
          headers: ["Product", "Category", "SKU", "Qty", "Cost Price", "Sale Price", "Stock Value", "Status"],
          rows,
          summaryLines: [
            ["Total Products", String(products.length)],
            ["Total Stock Value (Cost)", money(s.stockValue, cur)]
          ]
        };
      }

      case "Payment Report": {
        const custPays = payments
          .filter((p) => isDateInRange(p.date || p.payment_date, period, customFrom, customTo))
          .map((p) => ({
            date: dateOf(p.date || p.payment_date),
            flow: "Customer Receipt (+)",
            ref: p.invoice || p.invoice_id || "-",
            method: p.method || p.payment_method || "Cash",
            amount: number(p.amount)
          }));
        const supPays = supplierPayments
          .filter((p) => isDateInRange(p.date || p.payment_date, period, customFrom, customTo))
          .map((p) => ({
            date: dateOf(p.date || p.payment_date),
            flow: "Supplier Payment (-)",
            ref: p.supplier || p.purchase || "-",
            method: p.method || p.payment_method || "Cash",
            amount: number(p.amount)
          }));
        const all = [...custPays, ...supPays].sort((a, b) => b.date.localeCompare(a.date));
        const inTot = custPays.reduce((a, b) => a + b.amount, 0);
        const outTot = supPays.reduce((a, b) => a + b.amount, 0);
        return {
          title: "Payment Transactions Report",
          dateLabel,
          headers: ["Date", "Flow Type", "Reference / Party", "Method", "Amount"],
          rows: all.map((r) => [r.date, r.flow, r.ref, r.method, money(r.amount, cur)]),
          summaryLines: [
            ["Customer Receipts", money(inTot, cur)],
            ["Supplier Payments", money(outTot, cur)],
            ["Net Payment Flow", money(inTot - outTot, cur)]
          ]
        };
      }

      case "Outstanding Receivables": {
        const list = invoices.filter(
          (i) => i.status !== "Draft" && i.status !== "Rejected" && number(i.total) > number(i.paid)
        );
        return {
          title: "Outstanding Receivables Report",
          dateLabel: "All Open Balances (incl. Historical Unpaid Bills)",
          headers: ["Date", "Invoice #", "Type", "Customer", "Phone", "Total", "Paid", "Balance", "Status"],
          rows: list.map((i) => {
            const t = number(i.total);
            const p = number(i.paid);
            return [
              dateOf(i.date),
              i.invoice_number || i.id,
              i.isHistorical ? "Previous Bill" : "Current",
              i.customer || "-",
              i.phone || "-",
              money(t, cur),
              money(p, cur),
              money(Math.max(0, t - p), cur),
              paymentStatus(p, t)
            ];
          }),
          summaryLines: [
            ["Unpaid Invoices", String(list.length)],
            ["Total Outstanding Receivables", money(s.receivables, cur)]
          ]
        };
      }

      case "Outstanding Payables": {
        const list = purchases.filter((p) => {
          const tot = number(p.total_amount) || number(p.qty) * number(p.cost);
          return number(p.paid) < tot;
        });
        return {
          title: "Outstanding Payables Report",
          dateLabel: "All Open Supplier Balances (incl. Historical Bills)",
          headers: ["Date", "Ref #", "Type", "Supplier", "Description", "Total", "Paid", "Payable", "Status"],
          rows: list.map((p) => {
            const tot = number(p.total_amount) || number(p.qty) * number(p.cost);
            const pd = number(p.paid);
            return [
              dateOf(p.date),
              p.reference || p.id,
              p.isHistorical ? "Previous Bill" : "Purchase",
              p.supplier || "-",
              p.product || "-",
              money(tot, cur),
              money(pd, cur),
              money(Math.max(0, tot - pd), cur),
              paymentStatus(pd, tot)
            ];
          }),
          summaryLines: [
            ["Unpaid Supplier Bills", String(list.length)],
            ["Total Outstanding Payables", money(s.payables, cur)]
          ]
        };
      }

      case "Profit/Loss Report":
      default: {
        const rows = [
          ["Sales Revenue", money(s.periodSales, cur)],
          ["Cost of Goods Sold (COGS)", `- ${money(s.periodCogs, cur)}`],
          ["Gross Profit", money(s.grossProfit, cur)],
          ["Operating Other Income (Used Oil / Scrap / Other)", `+ ${money(s.operatingOtherIncome, cur)}`],
          ["Operating Expenses", `- ${money(s.periodExpenses - s.loanInterestExpense, cur)}`],
          ["Loan Interest Expense", `- ${money(s.loanInterestExpense, cur)}`],
          ["Net Business Profit / Loss", money(s.netProfit, cur)],
          ["Cash in Hand (Live)", money(s.cashInHand, cur)],
          ["Bank Balance (Live)", money(s.bankBalance, cur)],
          ["Customer Receivables (Live)", money(s.receivables, cur)],
          ["Supplier Payables (Live)", money(s.payables, cur)],
          ["Outstanding Loans (Live)", money(s.loansLiability, cur)]
        ];
        return {
          title: "Profit & Loss and Cash Flow Report",
          dateLabel,
          headers: ["Line Item", "Amount"],
          rows,
          summaryLines: [
            ["Gross Profit", money(s.grossProfit, cur)],
            ["Net Business Profit / Loss", money(s.netProfit, cur)],
            ["Cash in Hand", money(s.cashInHand, cur)]
          ]
        };
      }
    }
  }, [
    reportType,
    period,
    customFrom,
    customTo,
    includeHistorical,
    invoices,
    purchases,
    expenses,
    customers,
    suppliers,
    products,
    payments,
    supplierPayments,
    s,
    cur
  ]);

  const safeSlug = reportType.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <>
      <div className="form-panel">
        <div className="panel-head" style={{ marginBottom: 10, flexWrap: "wrap" }}>
          <div>
            <h3>Financial & Operational Reports</h3>
            <p>Select any report, apply date filters, and export filtered results to PDF or Excel.</p>
          </div>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            <select
              className="filter-select"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              aria-label="Select report type"
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt} value={rt}>{rt}</option>
              ))}
            </select>
            <DateFilterBar
              filter={period}
              setFilter={setPeriod}
              customFrom={customFrom}
              setCustomFrom={setCustomFrom}
              customTo={customTo}
              setCustomTo={setCustomTo}
            />
            {(reportType === "Sales Report" || reportType === "Purchase Report") && (
              <label className="perm-check-row" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={includeHistorical}
                  onChange={(e) => setIncludeHistorical(e.target.checked)}
                />
                <span>Include Historical Bills</span>
              </label>
            )}
          </div>
        </div>

        <div className="actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn primary"
            onClick={() =>
              exportReportPdf({
                title: reportData.title,
                dateLabel: reportData.dateLabel,
                businessName: bizName,
                headers: reportData.headers,
                rows: reportData.rows,
                summaryLines: reportData.summaryLines,
                filename: `${safeSlug}-${new Date().toISOString().slice(0, 10)}.pdf`
              })
            }
          >
            Export PDF
          </button>
          <button
            type="button"
            className="btn success"
            onClick={() =>
              exportReportExcel({
                title: reportData.title,
                dateLabel: reportData.dateLabel,
                businessName: bizName,
                headers: reportData.headers,
                rows: reportData.rows,
                summaryLines: reportData.summaryLines,
                filename: `${safeSlug}-${new Date().toISOString().slice(0, 10)}.xlsx`
              })
            }
          >
            Export Excel (.xlsx)
          </button>
          <button type="button" className="btn light" onClick={() => window.print()}>
            Print Report
          </button>
        </div>
      </div>

      <div className="stats">
        <Stat label="Sales Revenue" value={money(s.periodSales, cur)} icon="↗" tone="blue" foot={`${period} current sales`} />
        <Stat label="Operating Other Income" value={money(s.operatingOtherIncome, cur)} icon="+" tone="green" foot="Used Oil / Scrap / Other" />
        <Stat label="Cash in Hand (Live)" value={money(s.cashInHand, cur)} icon="₨" tone="orange" foot="All-time net cash" />
        <Stat label="Net Business Profit" value={money(s.netProfit, cur)} icon="✓" tone="purple" foot="Excludes Loans & Investments" />
      </div>

      {/* Filtered Report Table Preview */}
      {reportType !== "Profit/Loss Report" && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>{reportData.title}</h3>
              <p>Period: {reportData.dateLabel} · {reportData.rows.length} row(s)</p>
            </div>
          </div>
          <CommonTable
            headers={reportData.headers}
            rows={reportData.rows}
            renderRow={(row, idx) => (
              <tr key={idx}>
                {row.map((cell, ci) => (
                  <td key={ci} className={ci === 0 || ci === 1 ? "strong" : ""}>
                    {cell === "Paid" || cell === "Unpaid" || cell === "Partial" || cell === "In Stock" || cell === "Low Stock" || cell === "Out of Stock" || cell === "Clear" ? (
                      <Status value={cell} />
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            )}
          />
          {reportData.summaryLines.length > 0 && (
            <div className="report-list" style={{ marginTop: 12 }}>
              {reportData.summaryLines.map(([lbl, val]) => (
                <div key={lbl}><span>{lbl}</span><b>{val}</b></div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Profit & Loss and Cash Flow Panels */}
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Profit & Loss Statement ({period})</h3>
              <p>True business profitability excluding loan & capital receipts</p>
            </div>
          </div>
          <div className="report-list">
            <div><span>Total Sales Revenue</span><b>{money(s.periodSales, cur)}</b></div>
            <div><span>Cost of Goods Sold (COGS)</span><b>- {money(s.periodCogs, cur)}</b></div>
            <div><span>Gross Profit</span><b>{money(s.grossProfit, cur)}</b></div>
            <div><span>Operating Other Income (Used Oil / Scrap / Other)</span><b>+ {money(s.operatingOtherIncome, cur)}</b></div>
            <div><span>Operating Expenses</span><b>- {money(s.periodExpenses - s.loanInterestExpense, cur)}</b></div>
            {s.loanInterestExpense > 0 && (
              <div><span>Loan Interest Expense</span><b>- {money(s.loanInterestExpense, cur)}</b></div>
            )}
            <div className="report-total">
              <span>Net Profit / Loss</span>
              <b style={{ color: s.netProfit >= 0 ? "#168553" : "#c34b47" }}>
                {money(s.netProfit, cur)}
              </b>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Cash Flow Statement ({period})</h3>
              <p>Inflows & outflows across Sales, Other Income, Investments & Loans</p>
            </div>
          </div>
          <div className="report-list">
            <div><span>Sales Receipts (Customer Payments)</span><b>+ {money(s.salesReceipts, cur)}</b></div>
            <div><span>Other Income Receipts</span><b>+ {money(s.operatingOtherIncome, cur)}</b></div>
            <div><span>Investment Received (Capital)</span><b>+ {money(s.investmentReceived, cur)}</b></div>
            <div><span>Loan Received (Liability)</span><b>+ {money(s.loanReceived, cur)}</b></div>
            <div><span>Supplier Payments</span><b>- {money(s.supplierPaymentsOut, cur)}</b></div>
            <div><span>Operating Expenses</span><b>- {money(s.periodExpenses - s.loanInterestExpense, cur)}</b></div>
            <div><span>Loan Repayments (Principal + Interest)</span><b>- {money(s.loanRepayments + s.loanInterestExpense, cur)}</b></div>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Live Balance Sheet & Liquidity Snapshot</h3>
            <p>Current cumulative cash, bank, card, receivables, payables, and loan liabilities</p>
          </div>
        </div>
        <div className="report-list">
          <div><span>Cash in Hand</span><b>{money(s.cashInHand, cur)}</b></div>
          <div><span>Bank Balance</span><b>{money(s.bankBalance, cur)}</b></div>
          <div><span>Card Balance</span><b>{money(s.cardBalance, cur)}</b></div>
          <div><span>Customer Receivables (incl. unpaid historical bills)</span><b>{money(s.receivables, cur)}</b></div>
          <div><span>Supplier Payables (incl. unpaid historical bills)</span><b>{money(s.payables, cur)}</b></div>
          <div><span>Current Stock Value</span><b>{money(s.stockValue, cur)}</b></div>
          <div><span>Outstanding Loans / Liabilities</span><b>{money(s.loansLiability, cur)}</b></div>
        </div>
      </section>
    </>
  );
}
