import { useMemo, useState } from "react";
import { computeFinancialSnapshot, money } from "../utils/finance";
import { DateFilterBar, Stat } from "./UI";

export function ReportsView({
  products,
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
  const [period, setPeriod] = useState("This Month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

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
        customTo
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
      customTo
    ]
  );

  return (
    <>
      <div className="form-panel">
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <div>
            <h3>Cash Flow & Financial Reports</h3>
            <p>Sales, Other Income, Investments, and Loans are accounted separately without double-counting.</p>
          </div>
          <div className="actions">
            <DateFilterBar
              filter={period}
              setFilter={setPeriod}
              customFrom={customFrom}
              setCustomFrom={setCustomFrom}
              customTo={customTo}
              setCustomTo={setCustomTo}
            />
            <button type="button" className="btn light" onClick={() => window.print()}>
              Print Report
            </button>
          </div>
        </div>
      </div>

      <div className="stats">
        <Stat label="Sales Revenue" value={money(s.periodSales, cur)} icon="↗" tone="blue" foot={`${period} sales`} />
        <Stat label="Operating Other Income" value={money(s.operatingOtherIncome, cur)} icon="+" tone="green" foot="Used Oil / Scrap / Other" />
        <Stat label="Cash in Hand (Live)" value={money(s.cashInHand, cur)} icon="₨" tone="orange" foot="All-time net cash" />
        <Stat label="Net Business Profit" value={money(s.netProfit, cur)} icon="✓" tone="purple" foot="Excludes Loans & Investments" />
      </div>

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
          <div><span>Customer Receivables</span><b>{money(s.receivables, cur)}</b></div>
          <div><span>Supplier Payables</span><b>{money(s.payables, cur)}</b></div>
          <div><span>Current Stock Value</span><b>{money(s.stockValue, cur)}</b></div>
          <div><span>Outstanding Loans / Liabilities</span><b>{money(s.loansLiability, cur)}</b></div>
        </div>
      </section>
    </>
  );
}
