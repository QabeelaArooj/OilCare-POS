import { useMemo, useState } from "react";
import {
  buildChartBuckets,
  computeFinancialSnapshot,
  dateOf,
  isDateInRange,
  money,
  number
} from "../utils/finance";
import { CommonTable, DateFilterBar, Modal, Stat, Status } from "./UI";

export function DashboardView({
  products,
  purchases,
  invoices,
  payments,
  supplierPayments,
  expenses,
  otherIncome,
  loans,
  loanInstallments,
  users,
  activeUser,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotificationRecord,
  settings,
  onNavigate
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const isAdmin =
    activeUser?.role === "Admin / Manager" ||
    activeUser?.role === "Admin" ||
    activeUser?.permissions?.approveInvoices;

  // Graph & Pie Chart Date Filter
  const [graphFilter, setGraphFilter] = useState("This Year");
  const [graphFrom, setGraphFrom] = useState("");
  const [graphTo, setGraphTo] = useState("");

  // Pie Chart / Card Drill-down Modal state
  const [drillMode, setDrillMode] = useState(null); // "Sales" | "Purchases" | "Expenses" | "Profit" | "OtherIncome" | null
  const [drillFilter, setDrillFilter] = useState("This Year");
  const [drillFrom, setDrillFrom] = useState("");
  const [drillTo, setDrillTo] = useState("");

  // Live all-time balance cards + period graph snapshot
  const snapshot = useMemo(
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
        dateFilter: graphFilter,
        customFrom: graphFrom,
        customTo: graphTo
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
      graphFilter,
      graphFrom,
      graphTo
    ]
  );

  // Separate snapshot for Drill-down modal so its Date Filter works independently
  const drillSnapshot = useMemo(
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
        dateFilter: drillFilter,
        customFrom: drillFrom,
        customTo: drillTo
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
      drillFilter,
      drillFrom,
      drillTo
    ]
  );

  const buckets = useMemo(
    () =>
      buildChartBuckets({
        invoices,
        purchases,
        expenses,
        products,
        otherIncome,
        dateFilter: graphFilter,
        customFrom: graphFrom,
        customTo: graphTo
      }),
    [invoices, purchases, expenses, products, otherIncome, graphFilter, graphFrom, graphTo]
  );

  const maxBucketVal = Math.max(
    1,
    ...buckets.flatMap((b) => [b.sales, b.purchases, b.expenses, Math.max(0, b.profit)])
  );

  const openDrill = (mode) => {
    setDrillFilter(graphFilter);
    setDrillFrom(graphFrom);
    setDrillTo(graphTo);
    setDrillMode(mode);
  };

  // Interactive Pie Chart geometry (4 slices: Sales, Purchases, Expenses, Profit/Loss)
  const pieEntries = [
    { key: "Sales", label: "Sales", value: Math.max(0, snapshot.periodSales), color: "#2d78ee" },
    { key: "Purchases", label: "Purchases", value: Math.max(0, snapshot.periodPurchases), color: "#f2b34f" },
    { key: "Expenses", label: "Expenses", value: Math.max(0, snapshot.periodExpenses), color: "#a78bfa" },
    {
      key: "Profit",
      label: snapshot.netProfit >= 0 ? "Profit" : "Loss",
      value: Math.abs(snapshot.netProfit),
      rawValue: snapshot.netProfit,
      color: snapshot.netProfit >= 0 ? "#22b98a" : "#ef4444"
    }
  ];
  const pieTotal = pieEntries.reduce((s, e) => s + e.value, 0);

  const svgSlices = (() => {
    const r = 54;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    if (pieTotal <= 0) {
      return [
        {
          key: "empty",
          label: "No Activity",
          color: "#e2e8f0",
          dashArray: `${circumference} ${circumference}`,
          dashOffset: 0
        }
      ];
    }

    return pieEntries.map((entry) => {
      const length = (entry.value / pieTotal) * circumference;
      const slice = {
        ...entry,
        dashArray: `${length} ${circumference}`,
        dashOffset: -offset
      };
      offset += length;
      return slice;
    });
  })();

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="dashboard-sections">
      {/* Welcome & Quick Actions */}
      <div className="welcome">
        <div>
          <p className="eyebrow">BUSINESS OVERVIEW · {settings?.businessType?.toUpperCase()}</p>
          <h2>Welcome back, {activeUser?.name || "Admin"} 👋</h2>
          <p>Live financial position, cash flow, multi-user activity, and analytics at a glance.</p>
        </div>
        <div className="dashboard-actions">
          <button type="button" className="btn purchase-action" onClick={() => onNavigate("Stock / Inventory")}>
            ＋ Add Item
          </button>
          <button type="button" className="btn sale-action" onClick={() => onNavigate("Sales / Billing")}>
            ＋ Add Sale
          </button>
          <button type="button" className="btn primary" onClick={() => onNavigate("Purchases")}>
            ＋ Add Purchase
          </button>
          <button type="button" className="btn light" onClick={() => onNavigate("Other Income")}>
            ＋ Other Income
          </button>
          <button type="button" className="btn outline" onClick={() => onNavigate("Loan Management")}>
            ＋ Loans
          </button>
        </div>
      </div>

      {/* 5 Financial Cards in One Single Horizontal Row */}
      <div className="stats dashboard-stats five-cards-row">
        <Stat
          label="Payables"
          value={money(snapshot.payables, cur)}
          icon="↑"
          tone="purple"
          foot="Owed to suppliers"
          onClick={() => onNavigate("Purchases")}
        />
        <Stat
          label="Receivables"
          value={money(snapshot.receivables, cur)}
          icon="↓"
          tone="blue"
          foot="Owed by customers"
          onClick={() => onNavigate("Accounts")}
        />
        <Stat
          label="Stock Value"
          value={money(snapshot.stockValue, cur)}
          icon="▣"
          tone="green"
          foot="Qty × purchase cost"
          onClick={() => onNavigate("Stock / Inventory")}
        />
        <Stat
          label="Cash in Hand"
          value={money(snapshot.cashInHand, cur)}
          icon="₨"
          tone="orange"
          foot="Live available cash"
          onClick={() => onNavigate("Reports")}
        />
        <Stat
          label="Loans / Liabilities"
          value={money(snapshot.loansLiability, cur)}
          icon="⚖"
          tone="red"
          foot="Outstanding loan balance"
          onClick={() => onNavigate("Loan Management")}
        />
      </div>

      {/* Filter Bar for Graph & Pie Chart */}
      <div className="panel compact-panel">
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <div>
            <h3>Financial Period Filter</h3>
            <p>Filters the financial graph, pie chart, and period summary below</p>
          </div>
          <DateFilterBar
            filter={graphFilter}
            setFilter={setGraphFilter}
            customFrom={graphFrom}
            setCustomFrom={setGraphFrom}
            customTo={graphTo}
            setCustomTo={setGraphTo}
          />
        </div>
      </div>

      {/* Graph & Interactive Pie Chart */}
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Financial Performance Graph</h3>
              <p>Sales, Purchases, Expenses & Business Profit ({graphFilter})</p>
            </div>
            <div className="graph-mini-legend">
              <span><i className="dot" style={{ background: "#2d78ee" }} /> Sales</span>
              <span><i className="dot" style={{ background: "#f2b34f" }} /> Purchases</span>
              <span><i className="dot" style={{ background: "#a78bfa" }} /> Expenses</span>
              <span><i className="dot" style={{ background: "#22b98a" }} /> Profit</span>
            </div>
          </div>

          <div className="chart-bars multi-chart-bars">
            {buckets.length === 0 ? (
              <div className="empty" style={{ width: "100%" }}>No activity recorded in this period.</div>
            ) : (
              buckets.map((b) => (
                <div className="bar-col" key={b.key} title={`${b.label}: Sales ${money(b.sales, cur)} | Purchases ${money(b.purchases, cur)} | Expenses ${money(b.expenses, cur)} | Profit ${money(b.profit, cur)}`}>
                  <div className="grouped-bars">
                    <div className="g-bar sales" style={{ height: `${b.sales > 0 ? Math.max(6, (b.sales / maxBucketVal) * 100) : 2}%` }} />
                    <div className="g-bar purchases" style={{ height: `${b.purchases > 0 ? Math.max(6, (b.purchases / maxBucketVal) * 100) : 2}%` }} />
                    <div className="g-bar expenses" style={{ height: `${b.expenses > 0 ? Math.max(6, (b.expenses / maxBucketVal) * 100) : 2}%` }} />
                    <div
                      className="g-bar profit"
                      style={{
                        background: b.profit >= 0 ? "#22b98a" : "#ef4444",
                        height: `${Math.abs(b.profit) > 0 ? Math.max(6, (Math.abs(b.profit) / maxBucketVal) * 100) : 2}%`
                      }}
                    />
                  </div>
                  <small>{b.label}</small>
                </div>
              ))
            )}
          </div>
          <p className="chart-empty-note">
            Sales: <b>{money(snapshot.periodSales, cur)}</b> · Purchases: <b>{money(snapshot.periodPurchases, cur)}</b> · Expenses: <b>{money(snapshot.periodExpenses, cur)}</b> · Net Business Profit: <b style={{ color: snapshot.netProfit >= 0 ? "#168553" : "#c34b47" }}>{money(snapshot.netProfit, cur)}</b>
          </p>
        </section>

        <section className="panel sales-breakdown-panel">
          <div className="panel-head">
            <div>
              <h3>Business Breakdown (Click Slice)</h3>
              <p>Click any category to open detailed records</p>
            </div>
            <button type="button" className="btn light small" onClick={() => openDrill("OtherIncome")}>
              Other Income
            </button>
          </div>
          <div className="donut-area">
            <div className="svg-donut-wrap">
              <svg width="150" height="150" viewBox="0 0 150 150" className="svg-donut">
                {svgSlices.map((s) => (
                  <circle
                    key={s.key}
                    cx="75"
                    cy="75"
                    r="54"
                    fill="transparent"
                    stroke={s.color}
                    strokeWidth="22"
                    strokeDasharray={s.dashArray}
                    strokeDashoffset={s.dashOffset}
                    transform="rotate(-90 75 75)"
                    style={{ cursor: s.key === "empty" ? "default" : "pointer" }}
                    onClick={() => s.key !== "empty" && openDrill(s.key)}
                  >
                    <title>{s.label}: {money(s.rawValue ?? s.value, cur)}</title>
                  </circle>
                ))}
              </svg>
              <div className="svg-donut-center">
                <b style={{ color: snapshot.netProfit >= 0 ? "#168553" : "#c34b47" }}>
                  {money(snapshot.netProfit, cur)}
                </b>
                <small>{snapshot.netProfit >= 0 ? "Net Profit" : "Net Loss"}</small>
              </div>
            </div>

            <div className="legend activity-legend clickable-legend">
              {pieEntries.map((entry) => (
                <button
                  type="button"
                  key={entry.key}
                  className="legend-click-btn"
                  onClick={() => openDrill(entry.key)}
                >
                  <i className="dot" style={{ background: entry.color }} />
                  <span>{entry.label}</span>
                  <b>{money(entry.rawValue ?? entry.value, cur)}</b>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Multi-User Activity & Notifications Section */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              🔔 User Activity & Notifications {unreadCount > 0 && <span className="pill">{unreadCount} Unread</span>}
            </h3>
            <p>{isAdmin ? "Real-time activity across all users — click View Details to open the record" : "Your recent activity"}</p>
          </div>
          {unreadCount > 0 && (
            <button type="button" className="btn light small" onClick={onMarkAllNotificationsRead}>
              Mark All Read
            </button>
          )}
        </div>

        <CommonTable
          headers={["Status", "User", "Activity", "Record #", "Date & Time", "Amount", "Action"]}
          rows={notifications.slice(0, 15)}
          emptyText="No user activities recorded yet."
          renderRow={(n) => (
            <tr key={n.id} className={!n.isRead ? "unread-row" : ""}>
              <td>
                <span className={`status ${n.isRead ? "good" : "wait"}`}>
                  {n.isRead ? "Read" : "New"}
                </span>
              </td>
              <td className="strong">{n.userName || "Admin"}</td>
              <td>{n.activityType}</td>
              <td>{n.recordNumber || n.recordId || "-"}</td>
              <td>{n.createdAt ? new Date(n.createdAt).toLocaleString() : "-"}</td>
              <td>{number(n.amount) > 0 ? money(n.amount, cur) : "-"}</td>
              <td className="actions">
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => {
                    onMarkNotificationRead(n.id);
                    onOpenNotificationRecord(n);
                  }}
                >
                  View Details
                </button>
              </td>
            </tr>
          )}
        />
      </section>

      {/* User-wise Summary Table */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>👥 Team & User-Wise Overview</h3>
            <p>Active business users and their roles</p>
          </div>
          <button type="button" className="btn light" onClick={() => onNavigate("Users & Approvals")}>
            Manage Users
          </button>
        </div>
        <CommonTable
          headers={["Name", "Email", "Role", "Status"]}
          rows={users}
          renderRow={(u) => (
            <tr key={u.id}>
              <td className="strong">{u.name}</td>
              <td>{u.email || "-"}</td>
              <td>{u.role}</td>
              <td><Status value={u.status} /></td>
            </tr>
          )}
        />
      </section>

      {/* Pie Chart Interactive Drill-Down Modal */}
      <Modal
        open={Boolean(drillMode)}
        onClose={() => setDrillMode(null)}
        wide
        title={`${drillMode === "OtherIncome" ? "Other Income" : drillMode} Details`}
        subtitle="Inspect detailed financial records with independent date filtering."
      >
        <div className="drill-toolbar">
          <div className="tabs-bar" style={{ marginBottom: 0 }}>
            {[
              { id: "Sales", label: "Sales Invoices" },
              { id: "Purchases", label: "Purchases" },
              { id: "Expenses", label: "Expenses" },
              { id: "Profit", label: "Profit & Loss" },
              { id: "OtherIncome", label: "Other Income" }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tab-pill ${drillMode === t.id ? "active" : ""}`}
                onClick={() => setDrillMode(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <DateFilterBar
            filter={drillFilter}
            setFilter={setDrillFilter}
            customFrom={drillFrom}
            setCustomFrom={setDrillFrom}
            customTo={drillTo}
            setCustomTo={setDrillTo}
          />
        </div>

        {drillMode === "Sales" && (
          <CommonTable
            headers={["Invoice #", "Date", "Customer", "Method", "Total", "Paid", "Status"]}
            rows={drillSnapshot.periodInvoices}
            renderRow={(inv) => (
              <tr key={inv.id}>
                <td className="strong">{inv.invoice_number || inv.id}</td>
                <td>{dateOf(inv.date)}</td>
                <td>{inv.customer}</td>
                <td>{inv.paymentMethod || "Cash"}</td>
                <td>{money(inv.total, cur)}</td>
                <td>{money(inv.paid, cur)}</td>
                <td><Status value={inv.payment_status || inv.status} /></td>
              </tr>
            )}
          />
        )}

        {drillMode === "Purchases" && (
          <CommonTable
            headers={["Date", "Supplier", "Product", "Qty", "Total", "Paid", "Status"]}
            rows={drillSnapshot.periodPurchasesRecords}
            renderRow={(p) => {
              const tot = number(p.total_amount) || number(p.qty) * number(p.cost);
              return (
                <tr key={p.id}>
                  <td>{dateOf(p.date)}</td>
                  <td>{p.supplier || "-"}</td>
                  <td className="strong">{p.product}</td>
                  <td>{p.qty}</td>
                  <td>{money(tot, cur)}</td>
                  <td>{money(p.paid, cur)}</td>
                  <td><Status value={p.payment_status || "Paid"} /></td>
                </tr>
              );
            }}
          />
        )}

        {drillMode === "Expenses" && (
          <CommonTable
            headers={["Date", "Title", "Category", "Method", "Amount"]}
            rows={drillSnapshot.periodExpensesRecords}
            renderRow={(e) => (
              <tr key={e.id}>
                <td>{dateOf(e.date)}</td>
                <td className="strong">{e.title}</td>
                <td>{e.category}</td>
                <td>{e.method || "Cash"}</td>
                <td>{money(e.amount, cur)}</td>
              </tr>
            )}
          />
        )}

        {drillMode === "OtherIncome" && (
          <CommonTable
            headers={["Date", "Income Type", "Description", "Method", "Amount", "Accounting Class"]}
            rows={otherIncome.filter((inc) =>
              isDateInRange(inc.date || inc.income_date, drillFilter, drillFrom, drillTo)
            )}
            renderRow={(inc) => {
              const t = inc.incomeType || inc.income_type;
              const cls =
                t === "Loan Received"
                  ? "Liability (Not Profit)"
                  : t === "Investment Received"
                    ? "Equity (Not Profit)"
                    : "Operating Income";
              return (
                <tr key={inc.id}>
                  <td>{dateOf(inc.date || inc.income_date)}</td>
                  <td className="strong">{t}</td>
                  <td>{inc.description || "-"}</td>
                  <td>{inc.method || "Cash"}</td>
                  <td>{money(inc.amount, cur)}</td>
                  <td><span className="pill">{cls}</span></td>
                </tr>
              );
            }}
          />
        )}

        {drillMode === "Profit" && (
          <div className="report-list">
            <div><span>Total Sales Revenue</span><b>{money(drillSnapshot.periodSales, cur)}</b></div>
            <div><span>Less: Cost of Goods Sold (COGS)</span><b>- {money(drillSnapshot.periodCogs, cur)}</b></div>
            <div><span>Gross Profit</span><b>{money(drillSnapshot.grossProfit, cur)}</b></div>
            <div><span>Add: Operating Other Income (Used Oil / Scrap / Other)</span><b>+ {money(drillSnapshot.operatingOtherIncome, cur)}</b></div>
            <div><span>Less: Operating Expenses (incl. Loan Interest)</span><b>- {money(drillSnapshot.periodExpenses, cur)}</b></div>
            <div className="report-total">
              <span>Net Business Profit / Loss (Excludes Loans & Investments)</span>
              <b style={{ color: drillSnapshot.netProfit >= 0 ? "#168553" : "#c34b47" }}>
                {money(drillSnapshot.netProfit, cur)}
              </b>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
