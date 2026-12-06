import { money, number } from "./finance.js";

export const API_BASE = import.meta.env?.VITE_API_URL || "http://localhost:5000";

export function getAuthHeaders(extra = {}) {
  const activeId = typeof localStorage !== "undefined" ? localStorage.getItem("bizmanager_active_user_id") || "" : "";
  const activeClientId = typeof localStorage !== "undefined" ? localStorage.getItem("bizmanager_active_user_client_id") || "" : "";
  return {
    ...(activeId ? { "x-user-id": activeId } : {}),
    ...(activeClientId ? { "x-user-client-id": activeClientId } : {}),
    ...extra
  };
}

/**
 * Normalize phone number for WhatsApp wa.me links (handles Pakistan 03xx -> 923xx cleanly).
 */
export function normalizePhoneForWhatsApp(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Format a complete invoice message used identically across WhatsApp, SMS, and text receipts.
 */
export function buildCompleteInvoiceText(invoice, settings) {
  const companyName = settings?.businessName || "BizManager";
  const currency = settings?.currency || "PKR (Rs.)";
  const opt = settings?.optionalFields || {};

  const items = Array.isArray(invoice.items) && invoice.items.length > 0
    ? invoice.items
    : [{
        product: invoice.service || "Service / Item",
        qty: 1,
        price: number(invoice.total ?? invoice.total_amount),
        discount: 0,
        total: number(invoice.total ?? invoice.total_amount)
      }];

  const subtotal = number(invoice.subtotal ?? items.reduce((s, i) => s + number(i.qty) * number(i.price), 0));
  const discount = number(invoice.discount ?? 0);
  const total = number(invoice.total ?? invoice.total_amount ?? Math.max(0, subtotal - discount));
  const paid = number(invoice.paid ?? invoice.paid_amount ?? 0);
  const balance = Math.max(0, total - paid);

  const lines = [];
  lines.push(`*${companyName}*`);
  if (settings?.phone) lines.push(`Tel: ${settings.phone}`);
  if (settings?.address) lines.push(`${settings.address}`);
  lines.push("--------------------------------");
  lines.push(`Invoice #: ${invoice.invoice_number || invoice.id}`);
  lines.push(`Date/Time: ${invoice.dateTime || `${invoice.date || ""} ${invoice.time || ""}`.trim()}`);
  lines.push(`Customer: ${invoice.customer || invoice.customer_name || "-"}`);
  lines.push(`Phone: ${invoice.phone || "-"}`);

  if (opt.vehicleManagement && invoice.vehicle && invoice.vehicle !== "-") {
    const vParts = [invoice.vehicleMake, invoice.vehicleModel, invoice.vehicle].filter(Boolean);
    lines.push(`Vehicle: ${vParts.join(" · ")}`);
  }
  if (opt.meterReading && invoice.mileage) {
    lines.push(`Meter Reading: ${invoice.mileage} km`);
  }
  if (opt.nextOilChange && invoice.nextOilChange) {
    lines.push(`Next Oil Change: ${invoice.nextOilChange} km`);
  }

  lines.push("--------------------------------");
  lines.push("Items / Products:");
  items.forEach((item, idx) => {
    const q = number(item.qty ?? item.quantity ?? 1);
    const p = number(item.price ?? item.unit_price ?? 0);
    const d = number(item.discount ?? 0);
    const t = number(item.total ?? item.total_price ?? Math.max(0, q * p - d));
    lines.push(
      `${idx + 1}. ${item.product || item.item_name} | Qty: ${q} x ${money(p, currency)}${d > 0 ? ` (-${money(d, currency)})` : ""} = ${money(t, currency)}`
    );
  });

  lines.push("--------------------------------");
  lines.push(`Subtotal: ${money(subtotal, currency)}`);
  lines.push(`Total Discount: ${money(discount, currency)}`);
  lines.push(`Grand Total: ${money(total, currency)}`);
  lines.push(`Paid Amount: ${money(paid, currency)}`);
  lines.push(`Remaining Balance: ${money(balance, currency)}`);
  lines.push(`Payment Method: ${invoice.paymentMethod || invoice.payment_method || "Cash"}`);
  lines.push("--------------------------------");
  lines.push(settings?.printSettings?.footerNote || "Thank you for your business!");

  return lines.join("\n");
}

export function openWhatsAppInvoice(invoice, settings) {
  const phone = normalizePhoneForWhatsApp(invoice.phone);
  const text = buildCompleteInvoiceText(invoice, settings);
  const encoded = encodeURIComponent(text);
  const url = phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  window.open(url, "_blank", "noopener,noreferrer");
  return { ok: true, url, text };
}

export async function sendSmsInvoice(invoice, settings) {
  const text = buildCompleteInvoiceText(invoice, settings);
  const phone = String(invoice.phone || "").trim();
  if (!phone) {
    return { success: false, delivered: false, message: "Customer phone number is missing." };
  }

  try {
    const res = await fetch(`${API_BASE}/api/sms/send`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        to: phone,
        message: text,
        smsSettings: settings?.smsSettings || {}
      })
    });
    const data = await res.json();
    return data;
  } catch (error) {
    return {
      success: false,
      delivered: false,
      message: `Could not reach SMS server (${error.message}). SMS was NOT sent.`
    };
  }
}
