import { useMemo, useState } from "react";
import "./App.css";

const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-PK")}`;
const today = new Date().toISOString().slice(0, 10);

const initialProducts = [];
const initialCustomers = [];
const initialVehicles = [];
const initialInvoices = [];
const navGroups = [
  { heading: "WORKSPACE", items: ["Dashboard", "Sales / Billing", "Purchases", "Stock / Inventory"] },
  { heading: "MANAGEMENT", items: ["Customers", "Vehicles", "Suppliers", "Accounts", "Expenses"] },
  { heading: "INSIGHTS", items: ["Reports", "Users & Approvals", "Settings"] },
];

function App() {
  const [page, setPage] = useState("Dashboard");
  const [products, setProducts] = useState(initialProducts);
  const [customers, setCustomers] = useState(initialCustomers);
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [invoices, setInvoices] = useState(initialInvoices);
  const [payments, setPayments] = useState([]);
  const [users, setUsers] = useState([
    { id: 1, name: "Shop Admin", email: "fstautocare@gmail.com", role: "Admin", status: "Active" },
    { id: 2, name: "Partner 1", email: "", role: "Partner", status: "Active" },
  ]);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({});
  const [bill, setBill] = useState({ customer: "", phone: "", vehicle: "", service: "Oil Change", product: "", qty: 1, price: 0, discount: 0, paid: 0, mileage: "" });

  const totalSales = invoices.reduce((s, x) => s + Number(x.total), 0);
  const totalPaid = invoices.reduce((s, x) => s + Number(x.paid), 0);
  const stockValue = products.reduce((s, p) => s + p.qty * p.buy, 0);
  const lowStock = products.filter(p => p.qty <= p.min).length;
  const purchaseTotal = purchases.reduce((s, p) => s + Number(p.qty || 0) * Number(p.cost || 0), 0);
  const totalReceivable = Math.max(0, totalSales - totalPaid);
  // Current purchase entries are treated as payable until supplier-payment tracking is added.
  const totalPayable = purchaseTotal;
  const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const cashReceived = invoices.reduce((s, i) => s + Number(i.paid || 0), 0);
  const cashInHand = cashReceived - expenseTotal;
  const businessActivityTotal = totalSales + purchaseTotal + expenseTotal;
  const salesPct = businessActivityTotal ? totalSales / businessActivityTotal * 100 : 33.333;
  const purchasePct = businessActivityTotal ? purchaseTotal / businessActivityTotal * 100 : 33.333;
  const billTotal = Math.max(0, Number(bill.qty || 0) * Number(bill.price || 0) - Number(bill.discount || 0));

  const filtered = (rows, fields) => rows.filter(row => fields.some(f => String(row[f] ?? "").toLowerCase().includes(search.toLowerCase())));
  const updateForm = (key, value) => setForm(old => ({ ...old, [key]: value }));
  const flash = (msg) => { setNotice(msg); window.setTimeout(() => setNotice(""), 2800); };
  const resetForm = () => setForm({});

  function addRow(setter, rows, values, required = []) {
    if (required.some(k => !String(values[k] ?? "").trim())) return flash("Please fill all required fields.");
    setter([...rows, { id: Date.now(), ...values }]);
    resetForm();
    setSearch("");
    flash("Record added successfully.");
  }
  function createInvoice(mode) {
    if (!bill.customer.trim() || !bill.phone.trim()) return flash("Customer name and phone are required.");
    const id = `INV-${Date.now().toString().slice(-6)}`;
    const status = mode === "Draft" ? "Draft" : "Pending Approval";
    setInvoices(old => [{ id, customer: bill.customer, vehicle: bill.vehicle || "-", date: today, total: billTotal, paid: Number(bill.paid || 0), status }, ...old]);
    if (mode !== "Draft") {
      setProducts(old => old.map(p => p.name === bill.product ? { ...p, qty: Math.max(0, p.qty - Number(bill.qty || 1)) } : p));
    }
    flash(`${id} saved as ${status}. (Temporary browser data)`);
    if (mode !== "Draft") setBill({ customer: "", phone: "", vehicle: "", service: "Oil Change", product: "", qty: 1, price: 0, discount: 0, paid: 0, mileage: "" });
  }

  const pageTitle = page === "Sales / Billing" ? "Create Invoice" : page;
  const commonTable = (headers, rows, render) => (
    <div className="table-wrap"><table><thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.length ? rows.map(render) : <tr><td colSpan={headers.length} className="empty">No records found.</td></tr>}</tbody></table></div>
  );
  const deleteButton = (setter, rows, id) => <button className="btn danger small" onClick={() => { setter(rows.filter(x => x.id !== id)); flash("Record removed."); }}>Delete</button>;

  function dashboard() {
    // Pie chart compares sales, purchases and expenses.
    // When all values are zero, show three equal coloured slices as an empty-state visual.
    const donutStyle = {
      background: `conic-gradient(#2d78ee 0 ${salesPct}%, #f2b34f ${salesPct}% ${salesPct + purchasePct}%, #a78bfa ${salesPct + purchasePct}% 100%)`
    };
    return <>
      <div className="welcome">
        <div><p className="eyebrow">OVERVIEW</p><h2>Welcome back, Admin 👋</h2><p>Here is what is happening at your workshop today.</p></div>
        <div className="dashboard-actions">
          <button className="btn sale-action" onClick={() => setPage("Sales / Billing")}>＋ Add Sale</button>
          <button className="btn purchase-action" onClick={() => setPage("Purchases")}>＋ Add Purchase</button>
        </div>
      </div>
      <div className="stats dashboard-stats">
        <Stat label="Total Receivable" value={money(totalReceivable)} icon="↓" tone="blue" foot="Customer balance"/>
        <Stat label="Total Payable" value={money(totalPayable)} icon="↑" tone="purple" foot="Recorded purchases"/>
        <Stat label="Expenses" value={money(expenseTotal)} icon="−" tone="orange" foot="Recorded expenses"/>
        <Stat label="Stock Value" value={money(stockValue)} icon="▣" tone="green" foot="Current inventory cost"/>
        <Stat label="Cash in Hand" value={money(cashInHand)} icon="₨" tone="cyan" foot="Received less expenses"/>
        <Stat label="Low Stock Items" value={lowStock} icon="!" tone="pink" foot="At or below minimum"/>
      </div>
      <div className="dashboard-grid">
        <section className="panel"><div className="panel-head"><div><h3>Sales Overview</h3><p>Invoice totals currently recorded</p></div><span className="pill">All time</span></div><div className="chart-bars empty-chart">{Array.from({length:12},(_,i)=><div className="bar-col" key={i}><div className="bar empty-bar" style={{height:"8%"}}/><small>{["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]}</small></div>)}</div><p className="chart-empty-note">No sales recorded yet. This chart will show actual sales after invoices are added.</p></section>
        <section className="panel sales-breakdown-panel"><div className="panel-head"><div><h3>Sales, Purchase & Expense</h3><p>Workshop financial activity breakdown</p></div><span className="pill">All time</span></div><div className="donut-area"><div className="donut" style={donutStyle}><div><b>{money(businessActivityTotal)}</b><small>Total Activity</small></div></div><div className="legend activity-legend"><span><i className="dot paid"/> Sales <b>{money(totalSales)}</b></span><span><i className="dot pending"/> Purchases <b>{money(purchaseTotal)}</b></span><span><i className="dot expense"/> Expenses <b>{money(expenseTotal)}</b></span></div></div></section>
      </div>
      <section className="panel"><div className="panel-head"><div><h3>Recent Invoices</h3><p>Latest workshop transactions</p></div><button className="btn light" onClick={() => setPage("Reports")}>View reports</button></div>{commonTable(["Invoice","Customer","Vehicle","Date","Total","Paid","Status"], invoices.slice(0,6), x=><tr key={x.id}><td className="strong">{x.id}</td><td>{x.customer}</td><td>{x.vehicle}</td><td>{x.date}</td><td>{money(x.total)}</td><td>{money(x.paid)}</td><td><Status value={x.status}/></td></tr>)}</section>
    </>;
  }

  function inventory() {
    const rows = filtered(products, ["name","brand","category","sku"]);
    return <><div className="page-tools"><div><p className="muted">Manage oils, filters and workshop products.</p></div><span className="pill">Stock value: {money(stockValue)}</span></div>
      <div className="form-panel"><h3>Add Product</h3><div className="form-grid">
        <Field label="Product Name *" value={form.name||""} onChange={v=>updateForm("name",v)} placeholder="e.g. Engine Oil 10W-40"/>
        <Field label="Brand" value={form.brand||""} onChange={v=>updateForm("brand",v)} placeholder="Brand"/>
        <SelectField label="Category" value={form.category||"Engine Oil"} onChange={v=>updateForm("category",v)} options={["Engine Oil","Oil Filter","Air Filter","Other"]}/>
        <Field label="SKU / Code" value={form.sku||""} onChange={v=>updateForm("sku",v)} placeholder="Product code"/>
        <Field label="Opening Quantity" type="number" value={form.qty??""} onChange={v=>updateForm("qty",v)} placeholder="0"/>
        <Field label="Purchase Price" type="number" value={form.buy??""} onChange={v=>updateForm("buy",v)} placeholder="0"/>
        <Field label="Sale Price" type="number" value={form.sale??""} onChange={v=>updateForm("sale",v)} placeholder="0"/>
        <Field label="Minimum Stock" type="number" value={form.min??"5"} onChange={v=>updateForm("min",v)} placeholder="5"/>
      </div><button className="btn primary" onClick={()=>addRow(setProducts,products,{name:form.name,brand:form.brand||"",category:form.category||"Engine Oil",sku:form.sku||"",qty:Number(form.qty||0),buy:Number(form.buy||0),sale:Number(form.sale||0),min:Number(form.min||5)},["name"])}>Add Product</button></div>
      <section className="panel"><div className="panel-head"><h3>Inventory List ({products.length})</h3><Search value={search} setValue={setSearch}/></div>{commonTable(["Product","Brand","Category","SKU","Qty","Purchase","Sale","Stock Status","Action"],rows,p=><tr key={p.id}><td className="strong">{p.name}</td><td>{p.brand}</td><td>{p.category}</td><td>{p.sku}</td><td>{p.qty}</td><td>{money(p.buy)}</td><td>{money(p.sale)}</td><td><Status value={p.qty===0?"Out of Stock":p.qty<=p.min?"Low Stock":"In Stock"}/></td><td>{deleteButton(setProducts,products,p.id)}</td></tr>)}</section></>;
  }

  function customersPage() {
    const rows=filtered(customers,["name","phone","email","address"]);
    return <><div className="form-panel"><h3>Add Customer</h3><div className="form-grid"><Field label="Customer Name *" value={form.name||""} onChange={v=>updateForm("name",v)}/><Field label="Phone *" value={form.phone||""} onChange={v=>updateForm("phone",v)}/><Field label="Email" value={form.email||""} onChange={v=>updateForm("email",v)}/><Field label="Address" value={form.address||""} onChange={v=>updateForm("address",v)}/></div><button className="btn primary" onClick={()=>addRow(setCustomers,customers,{name:form.name,phone:form.phone,email:form.email||"",address:form.address||""},["name","phone"])}>Add Customer</button></div><section className="panel"><div className="panel-head"><h3>Customers ({customers.length})</h3><Search value={search} setValue={setSearch}/></div>{commonTable(["Name","Phone","Email","Address","Action"],rows,c=><tr key={c.id}><td className="strong">{c.name}</td><td>{c.phone}</td><td>{c.email||"-"}</td><td>{c.address||"-"}</td><td>{deleteButton(setCustomers,customers,c.id)}</td></tr>)}</section></>;
  }

  function vehiclesPage() {
    const rows=filtered(vehicles,["owner","reg","company","model"]);
    return <><div className="form-panel"><h3>Register Vehicle</h3><div className="form-grid"><Field label="Owner Name *" value={form.owner||""} onChange={v=>updateForm("owner",v)}/><Field label="Registration No. *" value={form.reg||""} onChange={v=>updateForm("reg",v)}/><Field label="Company" value={form.company||""} onChange={v=>updateForm("company",v)}/><Field label="Model" value={form.model||""} onChange={v=>updateForm("model",v)}/><Field label="Current Mileage" type="number" value={form.mileage??""} onChange={v=>updateForm("mileage",v)}/><Field label="Next Oil Change At" type="number" value={form.next??""} onChange={v=>updateForm("next",v)}/></div><button className="btn primary" onClick={()=>addRow(setVehicles,vehicles,{owner:form.owner,reg:form.reg,company:form.company||"",model:form.model||"",mileage:Number(form.mileage||0),next:Number(form.next||0)},["owner","reg"])}>Add Vehicle</button></div><section className="panel"><div className="panel-head"><h3>Vehicles ({vehicles.length})</h3><Search value={search} setValue={setSearch}/></div>{commonTable(["Owner","Registration","Company","Model","Mileage","Next Service","Action"],rows,v=><tr key={v.id}><td>{v.owner}</td><td className="strong">{v.reg}</td><td>{v.company}</td><td>{v.model}</td><td>{v.mileage}</td><td>{v.next}</td><td>{deleteButton(setVehicles,vehicles,v.id)}</td></tr>)}</section></>;
  }

  function billingPage() {
    return <><div className="billing-layout"><section className="form-panel"><div className="panel-head"><div><h3>Customer & Vehicle</h3><p>Enter customer details for this service</p></div><span className="pill">New invoice</span></div><div className="form-grid"><Field label="Customer Name *" value={bill.customer} onChange={v=>setBill({...bill,customer:v})}/><Field label="Phone Number *" value={bill.phone} onChange={v=>setBill({...bill,phone:v})}/><Field label="Vehicle Registration" value={bill.vehicle} onChange={v=>setBill({...bill,vehicle:v})}/><Field label="Current Mileage" type="number" value={bill.mileage} onChange={v=>setBill({...bill,mileage:v})}/></div><h3 className="subheading">Service & Product</h3><div className="form-grid"><SelectField label="Service" value={bill.service} onChange={v=>setBill({...bill,service:v})} options={["Oil Change","Oil + Filter Change","General Service","Other"]}/><SelectField label="Product" value={bill.product} onChange={v=>{const p=products.find(x=>x.name===v);setBill({...bill,product:v,price:p?.sale||bill.price});}} options={products.map(p=>p.name)}/><Field label="Quantity" type="number" value={bill.qty} onChange={v=>setBill({...bill,qty:v})}/><Field label="Unit Price (Rs.)" type="number" value={bill.price} onChange={v=>setBill({...bill,price:v})}/><Field label="Discount (Rs.)" type="number" value={bill.discount} onChange={v=>setBill({...bill,discount:v})}/><Field label="Paid Amount (Rs.)" type="number" value={bill.paid} onChange={v=>setBill({...bill,paid:v})}/></div></section><aside className="total-card"><h3>Invoice Summary</h3><div className="total-line"><span>Subtotal</span><b>{money(Number(bill.qty||0)*Number(bill.price||0))}</b></div><div className="total-line"><span>Discount</span><b>{money(bill.discount)}</b></div><div className="total-line grand"><span>Total</span><b>{money(billTotal)}</b></div><div className="total-line"><span>Paid</span><b>{money(bill.paid)}</b></div><div className="total-line"><span>Balance</span><b>{money(Math.max(0,billTotal-Number(bill.paid||0)))}</b></div><button className="btn light full" onClick={()=>createInvoice("Draft")}>Save as Draft</button><button className="btn primary full" onClick={()=>createInvoice("Pending")}>Save & Next</button><button className="btn outline full" onClick={()=>createInvoice("Pending")}>Save & Exit</button><p className="hint">Partner invoices are marked Pending Approval. Admin approval and database saving will be connected in backend.</p></aside></div></>;
  }

  function purchasesPage() {
    const rows=filtered(purchases,["supplier","product","reference"]);
    return <><div className="form-panel"><h3>Record Purchase / Stock In</h3><div className="form-grid"><Field label="Supplier" value={form.supplier||""} onChange={v=>updateForm("supplier",v)}/><Field label="Product Name *" value={form.product||""} onChange={v=>updateForm("product",v)}/><Field label="Invoice / Reference" value={form.reference||""} onChange={v=>updateForm("reference",v)}/><Field label="Quantity" type="number" value={form.qty??""} onChange={v=>updateForm("qty",v)}/><Field label="Unit Cost (Rs.)" type="number" value={form.cost??""} onChange={v=>updateForm("cost",v)}/><Field label="Purchase Date" type="date" value={form.date||today} onChange={v=>updateForm("date",v)}/></div><button className="btn primary" onClick={()=>{if(!form.product||!Number(form.qty))return flash("Product and quantity are required.");const item={id:Date.now(),supplier:form.supplier||"-",product:form.product,reference:form.reference||"-",qty:Number(form.qty),cost:Number(form.cost||0),date:form.date||today};setPurchases([item,...purchases]);setProducts(old=>old.map(p=>p.name.toLowerCase()===item.product.toLowerCase()?{...p,qty:p.qty+item.qty,buy:item.cost||p.buy}:p));resetForm();flash("Purchase recorded and matching stock increased.");}}>Save Purchase</button></div><section className="panel"><div className="panel-head"><h3>Purchase History</h3><Search value={search} setValue={setSearch}/></div>{commonTable(["Date","Supplier","Product","Reference","Qty","Unit Cost","Total"],rows,p=><tr key={p.id}><td>{p.date}</td><td>{p.supplier}</td><td>{p.product}</td><td>{p.reference}</td><td>{p.qty}</td><td>{money(p.cost)}</td><td>{money(p.qty*p.cost)}</td></tr>)}</section></>;
  }

  function suppliersPage() {
    const rows=filtered(suppliers,["name","phone","company"]);
    return <><div className="form-panel"><h3>Add Supplier</h3><div className="form-grid"><Field label="Supplier Name *" value={form.name||""} onChange={v=>updateForm("name",v)}/><Field label="Phone" value={form.phone||""} onChange={v=>updateForm("phone",v)}/><Field label="Company" value={form.company||""} onChange={v=>updateForm("company",v)}/><Field label="Address" value={form.address||""} onChange={v=>updateForm("address",v)}/></div><button className="btn primary" onClick={()=>addRow(setSuppliers,suppliers,{name:form.name,phone:form.phone||"",company:form.company||"",address:form.address||""},["name"])}>Add Supplier</button></div><section className="panel"><div className="panel-head"><h3>Suppliers</h3><Search value={search} setValue={setSearch}/></div>{commonTable(["Name","Phone","Company","Address","Action"],rows,s=><tr key={s.id}><td>{s.name}</td><td>{s.phone}</td><td>{s.company}</td><td>{s.address}</td><td>{deleteButton(setSuppliers,suppliers,s.id)}</td></tr>)}</section></>;
  }

  function expensesPage() {
    const rows=filtered(expenses,["title","category","note"]);
    const sum=expenses.reduce((s,e)=>s+e.amount,0);
    return <><div className="stats one"><Stat label="Recorded Expenses" value={money(sum)} icon="−" tone="orange" foot={`${expenses.length} entries`}/></div><div className="form-panel"><h3>Add Expense</h3><div className="form-grid"><Field label="Expense Title *" value={form.title||""} onChange={v=>updateForm("title",v)}/><SelectField label="Category" value={form.category||"Rent"} onChange={v=>updateForm("category",v)} options={["Rent","Electricity","Salaries","Transport","Tea / Food","Other"]}/><Field label="Amount (Rs.) *" type="number" value={form.amount??""} onChange={v=>updateForm("amount",v)}/><Field label="Date" type="date" value={form.date||today} onChange={v=>updateForm("date",v)}/><Field label="Notes" value={form.note||""} onChange={v=>updateForm("note",v)}/></div><button className="btn primary" onClick={()=>addRow(setExpenses,expenses,{title:form.title,category:form.category||"Other",amount:Number(form.amount||0),date:form.date||today,note:form.note||""},["title","amount"])}>Save Expense</button></div><section className="panel"><div className="panel-head"><h3>Expense History</h3><Search value={search} setValue={setSearch}/></div>{commonTable(["Date","Title","Category","Notes","Amount","Action"],rows,e=><tr key={e.id}><td>{e.date}</td><td>{e.title}</td><td>{e.category}</td><td>{e.note}</td><td>{money(e.amount)}</td><td>{deleteButton(setExpenses,expenses,e.id)}</td></tr>)}</section></>;
  }

  function accountsPage() {
    const balance=totalSales-totalPaid;
    return <><div className="stats"><Stat label="Total Invoiced" value={money(totalSales)} icon="▤" tone="blue" foot="Invoice totals"/><Stat label="Received" value={money(totalPaid)} icon="✓" tone="green" foot="Paid amount"/><Stat label="Customer Balance" value={money(balance)} icon="◷" tone="orange" foot="Outstanding"/></div><section className="panel"><div className="panel-head"><h3>Customer Receivables</h3></div>{commonTable(["Invoice","Customer","Invoice Total","Received","Balance","Status"],invoices.filter(i=>i.total>i.paid),i=><tr key={i.id}><td>{i.id}</td><td>{i.customer}</td><td>{money(i.total)}</td><td>{money(i.paid)}</td><td>{money(i.total-i.paid)}</td><td><Status value={i.status}/></td></tr>)}</section><div className="form-panel"><h3>Record Payment</h3><div className="form-grid"><SelectField label="Invoice" value={form.invoice||""} onChange={v=>updateForm("invoice",v)} options={invoices.map(i=>i.id)}/><Field label="Amount (Rs.)" type="number" value={form.amount??""} onChange={v=>updateForm("amount",v)}/><SelectField label="Method" value={form.method||"Cash"} onChange={v=>updateForm("method",v)} options={["Cash","Bank Transfer","Card","Other"]}/><Field label="Date" type="date" value={form.date||today} onChange={v=>updateForm("date",v)}/></div><button className="btn primary" onClick={()=>{const inv=invoices.find(i=>i.id===form.invoice);const amount=Number(form.amount||0);if(!inv||amount<=0)return flash("Select invoice and enter a valid amount.");setInvoices(old=>old.map(i=>i.id===inv.id?{...i,paid:Math.min(i.total,i.paid+amount),status:i.paid+amount>=i.total?"Paid":"Partially Paid"}:i));setPayments([{id:Date.now(),invoice:inv.id,amount,method:form.method||"Cash",date:form.date||today},...payments]);resetForm();flash("Payment recorded.");}}>Record Payment</button></div><section className="panel"><div className="panel-head"><h3>Payment History</h3></div>{commonTable(["Date","Invoice","Method","Amount"],payments,p=><tr key={p.id}><td>{p.date}</td><td>{p.invoice}</td><td>{p.method}</td><td>{money(p.amount)}</td></tr>)}</section></>;
  }

  function reportsPage() {
    const expenseTotal=expenses.reduce((s,e)=>s+e.amount,0);
    const purchaseTotal=purchases.reduce((s,p)=>s+p.qty*p.cost,0);
    return <><div className="stats"><Stat label="Sales" value={money(totalSales)} icon="↗" tone="blue" foot="Recorded invoices"/><Stat label="Payments" value={money(totalPaid)} icon="✓" tone="green" foot="Received"/><Stat label="Purchases" value={money(purchaseTotal)} icon="▣" tone="purple" foot="Recorded stock purchases"/><Stat label="Expenses" value={money(expenseTotal)} icon="−" tone="orange" foot="Operating expenses"/></div><section className="panel"><div className="panel-head"><h3>Business Summary</h3><button className="btn light" onClick={()=>window.print()}>Print Report</button></div><div className="report-list"><div><span>Total Sales</span><b>{money(totalSales)}</b></div><div><span>Amount Received</span><b>{money(totalPaid)}</b></div><div><span>Outstanding Customer Balance</span><b>{money(totalSales-totalPaid)}</b></div><div><span>Stock Purchase Cost</span><b>{money(purchaseTotal)}</b></div><div><span>Operating Expenses</span><b>{money(expenseTotal)}</b></div><div className="report-total"><span>Estimated Cash After Recorded Expenses & Purchases</span><b>{money(totalPaid-expenseTotal-purchaseTotal)}</b></div></div><p className="hint">This is a basic cash summary, not a complete accounting profit calculation. Product cost of goods sold and opening balances are not yet included.</p></section></>;
  }

  function approvalsPage() {
    const pending=invoices.filter(i=>i.status==="Pending Approval");
    return <><div className="stats one"><Stat label="Waiting for Admin" value={pending.length} icon="◷" tone="orange" foot="Submitted invoices"/></div><section className="panel"><div className="panel-head"><h3>Invoice Approval Queue</h3><span className="pill">Admin controls (UI preview)</span></div>{commonTable(["Invoice","Customer","Vehicle","Date","Total","Status","Action"],invoices.filter(i=>i.status==="Pending Approval"||i.status==="Rejected"),i=><tr key={i.id}><td>{i.id}</td><td>{i.customer}</td><td>{i.vehicle}</td><td>{i.date}</td><td>{money(i.total)}</td><td><Status value={i.status}/></td><td className="actions"><button className="btn success small" onClick={()=>setInvoices(old=>old.map(x=>x.id===i.id?{...x,status:"Approved"}:x))}>Approve</button><button className="btn danger small" onClick={()=>setInvoices(old=>old.map(x=>x.id===i.id?{...x,status:"Rejected"}:x))}>Reject</button></td></tr>)}</section><div className="form-panel"><h3>Users & Roles</h3><div className="form-grid"><Field label="User Name *" value={form.name||""} onChange={v=>updateForm("name",v)}/><Field label="Email" value={form.email||""} onChange={v=>updateForm("email",v)}/><SelectField label="Role" value={form.role||"Partner"} onChange={v=>updateForm("role",v)} options={["Admin","Partner"]}/><SelectField label="Status" value={form.status||"Active"} onChange={v=>updateForm("status",v)} options={["Active","Inactive"]}/></div><button className="btn primary" onClick={()=>addRow(setUsers,users,{name:form.name,email:form.email||"",role:form.role||"Partner",status:form.status||"Active"},["name"])}>Add User</button></div><section className="panel"><div className="panel-head"><h3>Registered Users</h3></div>{commonTable(["Name","Email","Role","Status","Action"],users,u=><tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td><Status value={u.status}/></td><td>{deleteButton(setUsers,users,u.id)}</td></tr>)}</section></>;
  }

  function settingsPage() {
    return <><section className="form-panel"><h3>Shop Profile</h3><p className="muted">These details are shown in the shop profile and can later be printed on invoices.</p><div className="form-grid"><Field label="Business Name" value={form.shopName??"FST Auto Care"} onChange={v=>updateForm("shopName",v)}/><Field label="Email" value={form.shopEmail??"fstautocare@gmail.com"} onChange={v=>updateForm("shopEmail",v)}/><Field label="Phone" value={form.shopPhone??"03074865575"} onChange={v=>updateForm("shopPhone",v)}/><Field label="Address" value={form.shopAddress??"Mianwali, Pakistan"} onChange={v=>updateForm("shopAddress",v)}/><SelectField label="Currency" value={form.currency??"PKR (Rs.)"} onChange={v=>updateForm("currency",v)} options={["PKR (Rs.)"]}/></div><button className="btn primary" onClick={()=>flash("Settings preview saved only for this screen. Connect database for permanent saving.")}>Save Settings</button></section><section className="panel"><h3>Backup & Data</h3><p className="muted">Export current browser records as a JSON backup file.</p><button className="btn light" onClick={()=>{const data={products,customers,vehicles,suppliers,purchases,expenses,invoices,payments,users};const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`oilcare-backup-${today}.json`;a.click();URL.revokeObjectURL(url);flash("Backup file downloaded.");}}>Download JSON Backup</button><p className="hint">This backup contains only records currently in this browser. It is not an automatic cloud or multi-device backup.</p></section></>;
  }

  function content() {
    switch(page) {
      case "Dashboard": return dashboard();
      case "Sales / Billing": return billingPage();
      case "Stock / Inventory": return inventory();
      case "Customers": return customersPage();
      case "Vehicles": return vehiclesPage();
      case "Purchases": return purchasesPage();
      case "Suppliers": return suppliersPage();
      case "Accounts": return accountsPage();
      case "Expenses": return expensesPage();
      case "Reports": return reportsPage();
      case "Users & Approvals": return approvalsPage();
      case "Settings": return settingsPage();
      default: return dashboard();
    }
  }

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">OC</div><div><b>OilCare</b><small>WORKSHOP MANAGEMENT</small></div></div>
      <div className="shop-chip"><span className="online-dot"/><div><b>FS T Auto Care</b><small>Shop workspace</small></div></div>
      {navGroups.map(group=><div className="nav-group" key={group.heading}><small className="nav-heading">{group.heading}</small>{group.items.map(item=><button key={item} className={`nav-item ${page===item?"active":""}`} onClick={()=>{setPage(item);setSearch("");resetForm();}}><span className="nav-icon">{({"Dashboard":"▦","Sales / Billing":"＋","Purchases":"⇩","Stock / Inventory":"▣","Customers":"♙","Vehicles":"▤","Suppliers":"♧","Accounts":"◈","Expenses":"−","Reports":"▥","Users & Approvals":"♧","Settings":"⚙"})[item]}</span>{item}{item==="Users & Approvals"&&<em>{invoices.filter(i=>i.status==="Pending Approval").length}</em>}</button>)}</div>)}
      <div className="sidebar-bottom"><div className="admin-avatar">A</div><div><b>Shop Admin</b><small>Administrator</small></div><span className="more">•••</span></div>
    </aside>
    <main className="main-area"><header className="topbar"><div><span className="crumb">OilCare</span><span className="crumb-sep">/</span><b>{pageTitle}</b></div><div className="top-actions"><span className="today-label">Today · {today}</span><button className="icon-button" title="Notifications">♧</button><div className="top-user">A</div></div></header>
      <div className="page-content"><div className="page-heading"><div><h1>{pageTitle}</h1><p>Manage your workshop operations in one place.</p></div>{page!=="Dashboard"&&page!=="Sales / Billing"&&<span className="pill">OilCare POS</span>}</div>{notice&&<div className="notice">{notice}</div>}{content()}<footer>OilCare POS · Workshop Management <span>Frontend preview · Data is temporary until backend connection</span></footer></div>
    </main>
  </div>;
}

function Stat({label,value,icon,tone,foot}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-foot">{foot}</div></div>; }
function Field({label,value,onChange,type="text",placeholder=""}) { return <label className="field"><span>{label}</span><input type={type} value={value} placeholder={placeholder} onChange={e=>onChange(e.target.value)}/></label>; }
function SelectField({label,value,onChange,options}) { return <label className="field"><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o} value={o}>{o}</option>)}</select></label>; }
function Search({value,setValue}) { return <input className="search" value={value} onChange={e=>setValue(e.target.value)} placeholder="Search records..."/>; }
function Status({value}) { const c=value==="Paid"||value==="Approved"||value==="Active"||value==="In Stock"?"good":value==="Rejected"||value==="Out of Stock"||value==="Inactive"?"bad":"wait"; return <span className={`status ${c}`}>{value}</span>; }

export default App;
