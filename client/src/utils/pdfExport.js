import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { money, number, paymentStatus } from "./finance.js";

function getPdfPageConfig(printSettings = {}) {
  const isThermal = printSettings.printerType === "Thermal Printer";
  if (!isThermal) {
    return { format: "a4", widthMm: 210, isReceipt: false, margin: 14 };
  }
  const size = printSettings.paperSize || "3 inch";
  let widthMm = 80;
  if (size === "2 inch") widthMm = 58;
  else if (size === "4 inch") widthMm = 104;
  else if (size === "Custom") widthMm = Math.max(52, number(printSettings.customWidthMm) || 80);
  const heightMm = Math.max(140, number(printSettings.customHeightMm) || 297);
  return { format: [widthMm, heightMm], widthMm, isReceipt: true, margin: 5 };
}

/**
 * Generate and download a multi-page A4 or thermal-receipt PDF invoice
 * containing complete shop, customer, vehicle, item, payment, and balance details.
 */
export function saveInvoiceAsPdf(invoice, settings) {
  const ps = settings?.printSettings || {};
  const opt = settings?.optionalFields || {};
  const cur = settings?.currency || "PKR (Rs.)";
  const cfg = getPdfPageConfig(ps);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: cfg.format
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = cfg.margin;
  let y = cfg.isReceipt ? 8 : 15;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(cfg.isReceipt ? 12 : 18);
  doc.text(settings?.businessName || "BizManager", pageWidth / 2, y, { align: "center" });
  y += cfg.isReceipt ? 4.5 : 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(cfg.isReceipt ? 7.5 : 9.5);
  const contactParts = [settings?.address, settings?.phone ? `Tel: ${settings.phone}` : "", settings?.email].filter(Boolean);
  for (const part of contactParts) {
    const wrapped = doc.splitTextToSize(String(part), pageWidth - margin * 2);
    doc.text(wrapped, pageWidth / 2, y, { align: "center" });
    y += wrapped.length * (cfg.isReceipt ? 3.5 : 4.2);
  }

  y += 2;
  doc.setDrawColor(180);
  doc.line(margin, y, pageWidth - margin, y);
  y += cfg.isReceipt ? 4 : 6;

  // Invoice & Customer Metadata
  const invNo = invoice.invoice_number || invoice.id || "-";
  const dateTime = invoice.dateTime || `${invoice.date || ""} ${invoice.time || ""}`.trim() || "-";
  const total = number(invoice.total ?? invoice.total_amount);
  const paid = number(invoice.paid ?? invoice.paid_amount);
  const subtotal = number(invoice.subtotal ?? total);
  const discount = number(invoice.discount ?? 0);
  const balance = Math.max(0, total - paid);
  const payStat = invoice.payment_status || paymentStatus(paid, total);
  const payMethod = invoice.paymentMethod || invoice.payment_method || "Cash";

  doc.setFontSize(cfg.isReceipt ? 8 : 10);
  const metaRows = [
    ["Invoice #:", String(invNo)],
    ["Date / Time:", String(dateTime)],
    ["Customer:", String(invoice.customer || invoice.customer_name || "-")],
    ["Phone:", String(invoice.phone || "-")]
  ];

  if (invoice.vehicle && invoice.vehicle !== "-") {
    const vText = [invoice.vehicleMake, invoice.vehicleModel, invoice.vehicle].filter(Boolean).join(" · ");
    metaRows.push(["Vehicle:", vText]);
  }
  if (opt.meterReading && invoice.mileage) {
    metaRows.push(["Meter Reading:", `${invoice.mileage} km`]);
  }
  if (opt.nextOilChange && invoice.nextOilChange) {
    metaRows.push(["Next Oil Change:", `${invoice.nextOilChange} km`]);
  }

  for (const [label, val] of metaRows) {
    doc.setFont("helvetica", "bold");
    doc.text(label, margin, y);
    doc.setFont("helvetica", "normal");
    const valLines = doc.splitTextToSize(val, pageWidth - margin * 2 - (cfg.isReceipt ? 24 : 36));
    doc.text(valLines, pageWidth - margin, y, { align: "right" });
    y += Math.max(1, valLines.length) * (cfg.isReceipt ? 4 : 5);
  }

  y += 2;

  // Items Table (supports automatic multi-page breaks for long invoices)
  const items = Array.isArray(invoice.items) && invoice.items.length > 0
    ? invoice.items
    : [{
        product: invoice.service || invoice.description || "Service / Item",
        qty: 1,
        price: total,
        discount: discount,
        total
      }];

  const tableBody = items.map((it, idx) => {
    const q = number(it.qty ?? it.quantity ?? 1);
    const p = number(it.price ?? it.unit_price ?? 0);
    const d = number(it.discount ?? 0);
    const t = number(it.total ?? it.total_price ?? Math.max(0, q * p - d));
    return [
      cfg.isReceipt ? String(it.product || it.item_name || "-") : `${idx + 1}. ${it.product || it.item_name || "-"}`,
      String(q),
      money(p, cur),
      money(d, cur),
      money(t, cur)
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Item / Service", "Qty", "Price", "Disc", "Total"]],
    body: tableBody,
    theme: cfg.isReceipt ? "plain" : "striped",
    styles: {
      fontSize: cfg.isReceipt ? 6.8 : 9,
      cellPadding: cfg.isReceipt ? 1.2 : 2.5,
      overflow: "linebreak"
    },
    headStyles: {
      fillColor: cfg.isReceipt ? [240, 240, 240] : [46, 108, 224],
      textColor: cfg.isReceipt ? [20, 20, 20] : [255, 255, 255],
      fontStyle: "bold"
    },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" }
    }
  });

  y = doc.lastAutoTable.finalY + (cfg.isReceipt ? 4 : 7);

  // Check page overflow for summary block
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + 42 > pageHeight - margin) {
    doc.addPage();
    y = margin + 4;
  }

  doc.setDrawColor(180);
  doc.line(margin, y, pageWidth - margin, y);
  y += cfg.isReceipt ? 4 : 6;

  const summaryRows = [
    ["Subtotal:", money(subtotal, cur)],
    ["Total Discount:", money(discount, cur)],
    ["Grand Total:", money(total, cur), true],
    ["Paid Amount:", money(paid, cur)],
    ["Remaining Balance:", money(balance, cur)],
    ["Payment Status:", String(payStat)],
    ["Payment Method:", String(payMethod)]
  ];

  for (const [lbl, val, bold] of summaryRows) {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? (cfg.isReceipt ? 9 : 11.5) : (cfg.isReceipt ? 7.8 : 9.5));
    doc.text(lbl, margin, y);
    doc.text(val, pageWidth - margin, y, { align: "right" });
    y += cfg.isReceipt ? 4.2 : 5.5;
  }

  if (invoice.notes) {
    y += 2;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(cfg.isReceipt ? 7 : 8.5);
    const noteLines = doc.splitTextToSize(`Notes: ${invoice.notes}`, pageWidth - margin * 2);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 4;
  }

  y += 3;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(cfg.isReceipt ? 7.5 : 9);
  doc.text(ps.footerNote || "Thank you for your business!", pageWidth / 2, y, { align: "center" });

  const safeName = String(invNo).replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`Invoice-${safeName}.pdf`);
}
