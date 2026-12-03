import { useState } from "react";
import { BUSINESS_TYPES } from "../config/businessTemplates";
import { money, number } from "../utils/finance";
import { CommonTable, Field, Search, SelectField, Status } from "./UI";

export function InventoryView({
  products,
  setProducts,
  settings,
  canDelete,
  onLogActivity,
  makeId,
  flash
}) {
  const opt = settings?.optionalFields || {};
  const cur = settings?.currency || "PKR (Rs.)";
  const businessPreset = BUSINESS_TYPES[settings?.businessType] || BUSINESS_TYPES["Other Business"];

  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: "",
    brand: "",
    category: businessPreset.categories[0] || "General",
    unit: businessPreset.units[0] || "Piece",
    sku: "",
    barcode: "",
    batchNumber: "",
    mfgDate: "",
    expiryDate: "",
    warranty: "",
    serialNumber: "",
    notes: "",
    qty: "",
    buy: "",
    sale: "",
    min: "5"
  });

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: "",
      brand: "",
      category: businessPreset.categories[0] || "General",
      unit: businessPreset.units[0] || "Piece",
      sku: "",
      barcode: "",
      batchNumber: "",
      mfgDate: "",
      expiryDate: "",
      warranty: "",
      serialNumber: "",
      notes: "",
      qty: "",
      buy: "",
      sale: "",
      min: "5"
    });
  };

  const stockValue = products.reduce(
    (sum, p) => sum + Math.max(0, number(p.qty)) * Math.max(0, number(p.buy)),
    0
  );

  const saveProduct = () => {
    const productName = form.name.trim();
    if (!productName) return flash("Product name is required.");

    const qty = number(form.qty);
    const buy = number(form.buy);
    const sale = number(form.sale);
    const min = number(form.min ?? 5);

    if (qty < 0 || buy < 0 || sale < 0 || min < 0) {
      return flash("Product quantities and prices cannot be negative.");
    }

    const dup = products.find(
      (p) => p.id !== editingId && p.name?.toLowerCase() === productName.toLowerCase()
    );
    if (dup) return flash("A product with this name already exists.");

    const payload = {
      name: productName,
      brand: form.brand.trim(),
      category: form.category || "General",
      unit: form.unit || "Piece",
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      batchNumber: form.batchNumber.trim(),
      mfgDate: form.mfgDate || "",
      expiryDate: form.expiryDate || "",
      warranty: form.warranty.trim(),
      serialNumber: form.serialNumber.trim(),
      extraFields: form.notes ? { notes: form.notes.trim() } : {},
      qty,
      buy,
      sale,
      min
    };

    if (editingId) {
      setProducts((old) =>
        old.map((p) => (p.id === editingId ? { ...p, ...payload } : p))
      );
      resetForm();
      flash("Product updated successfully.");
      return;
    }

    const id = makeId("product");
    setProducts((old) => [{ id, client_id: id, ...payload }, ...old]);
    onLogActivity?.({
      activityType: "New Product",
      recordType: "product",
      recordId: id,
      recordNumber: form.sku || id,
      amount: qty * buy,
      description: `Added product ${productName}`
    });
    resetForm();
    flash("Product added successfully.");
  };

  const q = search.trim().toLowerCase();
  const rows = products.filter((p) =>
    [p.name, p.brand, p.category, p.sku, p.barcode, p.batchNumber, p.serialNumber]
      .some((f) => String(f || "").toLowerCase().includes(q))
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <>
      <div className="page-tools">
        <p className="muted">
          Configured for <b>{settings?.businessType}</b>. Optional fields reflect Settings toggles.
        </p>
        <span className="pill">Total Stock Value: {money(stockValue, cur)}</span>
      </div>

      <div className="form-panel">
        <div className="panel-head">
          <h3>{editingId ? "Edit Product" : "Add Product"}</h3>
          {editingId && (
            <button type="button" className="btn outline small" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>
        <div className="form-grid">
          <Field label="Product Name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field label="Brand / Manufacturer" value={form.brand} onChange={(v) => setForm({ ...form, brand: v })} />
          <SelectField
            label="Category"
            value={form.category}
            onChange={(v) => setForm({ ...form, category: v })}
            options={Array.from(new Set([...businessPreset.categories, form.category].filter(Boolean)))}
          />
          <SelectField
            label="Unit"
            value={form.unit}
            onChange={(v) => setForm({ ...form, unit: v })}
            options={Array.from(new Set([...businessPreset.units, form.unit].filter(Boolean)))}
          />
          <Field label="SKU / Code" value={form.sku} onChange={(v) => setForm({ ...form, sku: v })} />
          {opt.barcode && (
            <Field label="Barcode" value={form.barcode} onChange={(v) => setForm({ ...form, barcode: v })} />
          )}
          {opt.batchNumber && (
            <Field label="Batch Number" value={form.batchNumber} onChange={(v) => setForm({ ...form, batchNumber: v })} />
          )}
          {opt.mfgDate && (
            <Field label="Manufacturing Date" type="date" value={form.mfgDate} onChange={(v) => setForm({ ...form, mfgDate: v })} />
          )}
          {opt.expiryDate && (
            <Field label="Expiry Date" type="date" value={form.expiryDate} onChange={(v) => setForm({ ...form, expiryDate: v })} />
          )}
          {opt.productWarranty && (
            <Field label="Warranty Period" value={form.warranty} onChange={(v) => setForm({ ...form, warranty: v })} placeholder="e.g. 1 Year" />
          )}
          {opt.serialNumber && (
            <Field label="Serial Number" value={form.serialNumber} onChange={(v) => setForm({ ...form, serialNumber: v })} />
          )}
          <Field label="Opening Quantity" type="number" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} />
          <Field label="Purchase Price" type="number" value={form.buy} onChange={(v) => setForm({ ...form, buy: v })} />
          <Field label="Sale Price" type="number" value={form.sale} onChange={(v) => setForm({ ...form, sale: v })} />
          <Field label="Minimum Stock Alert" type="number" value={form.min} onChange={(v) => setForm({ ...form, min: v })} />
          {opt.extraProductFields && (
            <Field label="Additional Product Specs / Notes" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
          )}
        </div>
        <button type="button" className="btn primary" onClick={saveProduct}>
          {editingId ? "Update Product" : "Add Product"}
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h3>Inventory List ({rows.length})</h3>
          <Search value={search} setValue={setSearch} placeholder="Search product, SKU, barcode..." />
        </div>
        <CommonTable
          headers={[
            "Product",
            "Category",
            ...(opt.barcode ? ["Barcode"] : []),
            ...(opt.batchNumber ? ["Batch"] : []),
            ...(opt.expiryDate ? ["Expiry"] : []),
            "Qty",
            "Purchase",
            "Sale",
            "Status",
            "Actions"
          ]}
          rows={rows}
          renderRow={(p) => {
            const isExpired = opt.expiryDate && p.expiryDate && p.expiryDate < todayStr;
            return (
              <tr key={p.id}>
                <td>
                  <div className="strong">{p.name}</div>
                  <div className="muted">
                    {[p.brand, p.sku, opt.productWarranty && p.warranty ? `Warranty: ${p.warranty}` : ""].filter(Boolean).join(" · ")}
                  </div>
                </td>
                <td>{p.category} ({p.unit || "Pc"})</td>
                {opt.barcode && <td>{p.barcode || "-"}</td>}
                {opt.batchNumber && <td>{p.batchNumber || "-"}</td>}
                {opt.expiryDate && (
                  <td>
                    <span style={{ color: isExpired ? "#c34b47" : undefined, fontWeight: isExpired ? 700 : 400 }}>
                      {p.expiryDate || "-"} {isExpired ? "(Expired)" : ""}
                    </span>
                  </td>
                )}
                <td>{number(p.qty)}</td>
                <td>{money(p.buy, cur)}</td>
                <td>{money(p.sale, cur)}</td>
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
                <td className="actions">
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => {
                      setEditingId(p.id);
                      setForm({
                        name: p.name || "",
                        brand: p.brand || "",
                        category: p.category || "General",
                        unit: p.unit || "Piece",
                        sku: p.sku || "",
                        barcode: p.barcode || "",
                        batchNumber: p.batchNumber || "",
                        mfgDate: p.mfgDate || "",
                        expiryDate: p.expiryDate || "",
                        warranty: p.warranty || "",
                        serialNumber: p.serialNumber || "",
                        notes: p.extraFields?.notes || "",
                        qty: p.qty ?? 0,
                        buy: p.buy ?? 0,
                        sale: p.sale ?? 0,
                        min: p.min ?? 5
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
                        setProducts((old) => old.filter((x) => x.id !== p.id));
                        flash("Product removed.");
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
    </>
  );
}
