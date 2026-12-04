import { money, number } from "./finance.js";
import { API_BASE, getAuthHeaders } from "./invoiceShare.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normalizeInvoiceForPrint(invoice = {}, settings = {}) {
  const ps = settings?.printSettings || {};
  const opt = settings?.optionalFields || {};
  const cur = settings?.currency || "PKR (Rs.)";

  const rawItems =
    Array.isArray(invoice.items) && invoice.items.length
      ? invoice.items
      : [
          {
            product: invoice.service || "Service / Product",
            qty: 1,
            price: number(invoice.total ?? invoice.total_amount),
            discount: 0,
            total: number(invoice.total ?? invoice.total_amount)
          }
        ];

  const items = rawItems.map((it) => {
    const qty = number(it.qty ?? it.quantity ?? 1);
    const price = number(it.price ?? it.unit_price ?? 0);
    const disc = number(it.discount ?? 0);
    const total = number(it.total ?? it.total_price ?? Math.max(0, qty * price - disc));
    return {
      product: String(it.product || it.item_name || "Item"),
      qty,
      price,
      discount: disc,
      total
    };
  });

  const subtotal = number(
    invoice.subtotal ?? items.reduce((s, i) => s + number(i.qty) * number(i.price), 0)
  );
  const discount = number(invoice.discount ?? 0);
  const total = number(invoice.total ?? invoice.total_amount ?? Math.max(0, subtotal - discount));
  const paid = number(invoice.paid ?? invoice.paid_amount ?? 0);
  const balance = Math.max(0, total - paid);

  const vehicleRaw = invoice.vehicle && invoice.vehicle !== "-" ? invoice.vehicle : invoice.vehicle_reg;
  const vehicleParts = [invoice.vehicleMake, invoice.vehicleModel, vehicleRaw].filter(Boolean);
  const vehicleDisplay = vehicleParts.join(" · ");

  const themeAccent =
    ps.invoiceTheme === "Classic"
      ? "#111827"
      : ps.invoiceTheme === "Minimal"
        ? "#475569"
        : ps.invoiceTheme === "Thermal Bold"
          ? "#000000"
          : "#2563eb";

  return {
    ps,
    opt,
    cur,
    businessName: settings?.businessName || "BizManager",
    businessAddress: settings?.address || "",
    businessPhone: settings?.phone || "",
    businessEmail: settings?.email || "",
    logoData: ps.showLogo !== false && settings?.logoData ? settings.logoData : "",
    invoiceNumber: String(invoice.invoice_number || invoice.id || "INVOICE"),
    dateTime: String(
      invoice.dateTime ||
        [invoice.date || invoice.invoice_date, invoice.time].filter(Boolean).join(" ") ||
        ""
    ),
    customer: String(invoice.customer || invoice.customer_name || "-"),
    customerPhone: String(invoice.phone || "-"),
    vehicleDisplay,
    showVehicle: Boolean(opt.vehicleManagement && vehicleDisplay),
    mileage: invoice.mileage,
    showMileage: Boolean(opt.meterReading && invoice.mileage),
    nextOilChange: invoice.nextOilChange,
    showNextOilChange: Boolean(opt.nextOilChange && invoice.nextOilChange),
    items,
    subtotal,
    discount,
    total,
    paid,
    balance,
    paymentMethod: String(invoice.paymentMethod || invoice.payment_method || "Cash"),
    paymentStatus: String(invoice.payment_status || invoice.status || ""),
    notes: String(invoice.notes || "").trim(),
    footerNote: ps.footerNote || "Thank you for your business!",
    themeAccent
  };
}

export function getPaperWidthCss(printSettings = {}) {
  const size = printSettings.paperSize || "3 inch";
  if (printSettings.printerType === "Regular Printer" && size === "Custom") {
    return `${number(printSettings.customWidthMm) || 210}mm`;
  }
  if (printSettings.printerType === "Regular Printer") {
    return "210mm";
  }
  switch (size) {
    case "2 inch":
      return "58mm";
    case "3 inch":
      return "80mm";
    case "4 inch":
      return "104mm";
    case "Custom":
      return `${Math.max(40, number(printSettings.customWidthMm) || 80)}mm`;
    default:
      return "80mm";
  }
}

export function buildEscPosLines(invoice, settings) {
  const opt = settings?.optionalFields || {};
  const cur = settings?.currency || "PKR (Rs.)";
  const items = Array.isArray(invoice.items) && invoice.items.length
    ? invoice.items
    : [{ product: invoice.service || "Item", qty: 1, price: number(invoice.total), discount: 0, total: number(invoice.total) }];

  const total = number(invoice.total ?? invoice.total_amount);
  const paid = number(invoice.paid ?? invoice.paid_amount);
  const balance = Math.max(0, total - paid);

  const lines = [
    settings?.businessName || "BizManager",
    ...(settings?.address ? [settings.address] : []),
    ...(settings?.phone ? [`Tel: ${settings.phone}`] : []),
    ...(settings?.email ? [settings.email] : []),
    "--------------------------------",
    `Inv: ${invoice.invoice_number || invoice.id}`,
    `Date: ${invoice.dateTime || invoice.date || ""}`,
    `Cust: ${invoice.customer || "-"} (${invoice.phone || "-"})`
  ];

  if (opt.vehicleManagement && invoice.vehicle && invoice.vehicle !== "-") {
    lines.push(`Veh: ${invoice.vehicle}`);
  }
  if (opt.meterReading && invoice.mileage) {
    lines.push(`Meter: ${invoice.mileage} km`);
  }
  if (opt.nextOilChange && invoice.nextOilChange) {
    lines.push(`Next Oil: ${invoice.nextOilChange} km`);
  }

  lines.push("--------------------------------");
  items.forEach((it) => {
    const q = number(it.qty ?? 1);
    const p = number(it.price ?? 0);
    const t = number(it.total ?? q * p);
    lines.push(`${it.product || it.item_name} x${q} @${p} = ${t}`);
  });
  lines.push("--------------------------------");
  lines.push(`Subtotal: ${money(invoice.subtotal ?? total, cur)}`);
  lines.push(`Discount: ${money(invoice.discount ?? 0, cur)}`);
  lines.push(`TOTAL:    ${money(total, cur)}`);
  lines.push(`Paid:     ${money(paid, cur)}`);
  lines.push(`Balance:  ${money(balance, cur)}`);
  lines.push(`Method:   ${invoice.paymentMethod || "Cash"}`);
  lines.push("--------------------------------");
  lines.push(settings?.printSettings?.footerNote || "Thank you!");
  return lines;
}

export function buildPrintableHtml(invoice, settings) {
  const data = normalizeInvoiceForPrint(invoice, settings);
  const { ps, cur, themeAccent } = data;
  const width = getPaperWidthCss(ps);
  const fontSize = Math.max(9, Math.min(20, number(ps.fontSizePx) || 12));
  const margin = Math.max(0, Math.min(25, number(ps.marginMm) || 4));
  const copies = Math.max(1, Math.min(5, number(ps.numberOfCopies) || 1));
  const boldStyle = ps.boldText ? "700" : "400";
  const extraBreaks = "<br/>".repeat(Math.max(0, Math.min(10, number(ps.extraLinesAtEnd) || 0)));

  const copyBlock = `
    <div class="receipt-copy">
      <div class="header">
        ${data.logoData ? `<img src="${data.logoData}" alt="Logo" class="logo" />` : ""}
        <h2 style="color:${themeAccent}; font-weight:${boldStyle};">${escapeHtml(data.businessName)}</h2>
        ${data.businessAddress ? `<p>${escapeHtml(data.businessAddress)}</p>` : ""}
        ${data.businessPhone ? `<p>Phone: ${escapeHtml(data.businessPhone)}</p>` : ""}
        ${data.businessEmail ? `<p>${escapeHtml(data.businessEmail)}</p>` : ""}
      </div>
      <div class="divider"></div>
      <div class="meta">
        <div><span>Invoice #:</span><b>${escapeHtml(data.invoiceNumber)}</b></div>
        <div><span>Date/Time:</span><b>${escapeHtml(data.dateTime)}</b></div>
        <div><span>Customer:</span><b>${escapeHtml(data.customer)}</b></div>
        <div><span>Phone:</span><b>${escapeHtml(data.customerPhone)}</b></div>
        ${data.showVehicle ? `<div><span>Vehicle:</span><b>${escapeHtml(data.vehicleDisplay)}</b></div>` : ""}
        ${data.showMileage ? `<div><span>Meter Reading:</span><b>${escapeHtml(data.mileage)} km</b></div>` : ""}
        ${data.showNextOilChange ? `<div><span>Next Oil Change:</span><b>${escapeHtml(data.nextOilChange)} km</b></div>` : ""}
      </div>
      <div class="divider"></div>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="r">Qty</th>
            <th class="r">Price</th>
            ${ps.invoiceLayout === "Detailed" ? `<th class="r">Disc</th>` : ""}
            <th class="r">Total</th>
          </tr>
        </thead>
        <tbody>
          ${data.items.map((it) => `
            <tr>
              <td>${escapeHtml(it.product)}</td>
              <td class="r">${it.qty}</td>
              <td class="r">${escapeHtml(money(it.price, cur))}</td>
              ${ps.invoiceLayout === "Detailed" ? `<td class="r">${escapeHtml(money(it.discount, cur))}</td>` : ""}
              <td class="r">${escapeHtml(money(it.total, cur))}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      <div class="divider"></div>
      <div class="totals">
        <div><span>Subtotal</span><span>${escapeHtml(money(data.subtotal, cur))}</span></div>
        <div><span>Discount</span><span>${escapeHtml(money(data.discount, cur))}</span></div>
        <div class="grand"><span>Grand Total</span><span>${escapeHtml(money(data.total, cur))}</span></div>
        <div><span>Paid Amount</span><span>${escapeHtml(money(data.paid, cur))}</span></div>
        <div><span>Remaining Balance</span><span>${escapeHtml(money(data.balance, cur))}</span></div>
        <div><span>Payment Method</span><span>${escapeHtml(data.paymentMethod)}</span></div>
      </div>
      <div class="divider"></div>
      <p class="footer">${escapeHtml(data.footerNote)}</p>
      ${extraBreaks}
    </div>
  `;

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Invoice ${escapeHtml(data.invoiceNumber)}</title>
        <style>
          @page { size: ${width} auto; margin: ${margin}mm; }
          body { font-family: ${ps.textPrinting ? "'Courier New', monospace" : "Arial, sans-serif"}; font-size: ${fontSize}px; color: #111; margin: 0; padding: ${margin}mm; width: ${width}; box-sizing: border-box; }
          .receipt-copy { page-break-after: always; }
          .receipt-copy:last-child { page-break-after: auto; }
          .header { text-align: center; }
          .header h2 { margin: 4px 0; font-size: ${fontSize + 4}px; }
          .header p { margin: 2px 0; font-size: ${Math.max(9, fontSize - 1)}px; color: #444; }
          .logo { max-width: 72px; max-height: 72px; object-fit: contain; margin-bottom: 4px; }
          .divider { border-top: 1px dashed #999; margin: 7px 0; }
          .meta div, .totals div { display: flex; justify-content: space-between; margin: 3px 0; gap: 8px; }
          .totals .grand { font-weight: 800; font-size: ${fontSize + 2}px; border-top: 1px solid #333; padding-top: 4px; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; font-size: ${Math.max(9, fontSize - 1)}px; }
          th, td { text-align: left; padding: 3px 2px; border-bottom: 1px dotted #ddd; }
          .r { text-align: right; }
          .footer { text-align: center; margin-top: 8px; font-weight: ${boldStyle}; }
        </style>
      </head>
      <body>
        ${Array.from({ length: copies }).map(() => copyBlock).join("")}
      </body>
    </html>
  `;
}

export async function printInvoiceDocument(invoice, settings) {
  const ps = settings?.printSettings || {};

  // If thermal ESC/POS network printer IP is configured, dispatch hardware ESC/POS print (supports cut & drawer)
  if (ps.printerType === "Thermal Printer" && ps.escposHost?.trim()) {
    try {
      const res = await fetch(`${API_BASE}/api/print/escpos`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          host: ps.escposHost.trim(),
          port: number(ps.escposPort) || 9100,
          lines: buildEscPosLines(invoice, settings),
          copies: number(ps.numberOfCopies) || 1,
          boldHeader: Boolean(ps.boldText),
          autoCut: Boolean(ps.autoCutPaper),
          openCashDrawer: Boolean(ps.openCashDrawer),
          extraLines: number(ps.extraLinesAtEnd) || 0
        })
      });
      const data = await res.json();
      if (res.ok && data.printed) {
        return { mode: "escpos", ...data };
      }
      // Fall back to browser print dialog if ESC/POS bridge returned an error
      openBrowserPrintWindow(invoice, settings);
      return { mode: "browser_fallback", ...data };
    } catch (error) {
      openBrowserPrintWindow(invoice, settings);
      return {
        mode: "browser_fallback",
        printed: false,
        message: `ESC/POS bridge unavailable (${error.message}). Opened browser print dialog instead.`
      };
    }
  }

  openBrowserPrintWindow(invoice, settings);
  return {
    mode: "browser",
    printed: true,
    message: "Opened browser print dialog."
  };
}

function openBrowserPrintWindow(invoice, settings) {
  const html = buildPrintableHtml(invoice, settings);
  const win = window.open("", "_blank", "width=480,height=720");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    win.print();
  }, 250);
}
