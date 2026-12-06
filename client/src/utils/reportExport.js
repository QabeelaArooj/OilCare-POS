import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

/**
 * Export any filtered report dataset (headers, rows, summary totals) as a formatted multi-page PDF.
 */
export function exportReportPdf({
  title,
  subtitle = "",
  dateLabel = "All Time",
  businessName = "BizManager",
  headers = [],
  rows = [],
  summaryLines = [],
  filename = "report.pdf"
}) {
  const doc = new jsPDF({ orientation: headers.length > 6 ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 14;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(businessName, 14, y);
  y += 6;

  doc.setFontSize(12);
  doc.text(title, 14, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Period: ${dateLabel}${subtitle ? ` | ${subtitle}` : ""} | Generated: ${new Date().toLocaleString()}`, 14, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    head: [headers],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [46, 108, 224], textColor: 255, fontStyle: "bold" }
  });

  if (summaryLines.length > 0) {
    let sy = doc.lastAutoTable.finalY + 8;
    if (sy + summaryLines.length * 6 > doc.internal.pageSize.getHeight() - 12) {
      doc.addPage();
      sy = 16;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Report Totals & Summary", 14, sy);
    sy += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    for (const [label, val] of summaryLines) {
      doc.text(String(label), 14, sy);
      doc.text(String(val), pageWidth - 14, sy, { align: "right" });
      sy += 5;
    }
  }

  doc.save(filename);
}

/**
 * Export any filtered report dataset (headers, rows, summary totals) as a genuine .xlsx Excel workbook.
 */
export function exportReportExcel({
  title,
  dateLabel = "All Time",
  businessName = "BizManager",
  headers = [],
  rows = [],
  summaryLines = [],
  filename = "report.xlsx"
}) {
  const sheetRows = [
    [businessName],
    [title],
    [`Period: ${dateLabel}`, `Generated: ${new Date().toLocaleString()}`],
    [],
    headers,
    ...rows
  ];

  if (summaryLines.length > 0) {
    sheetRows.push([]);
    sheetRows.push(["Summary", "Value"]);
    summaryLines.forEach(([k, v]) => sheetRows.push([k, v]));
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31) || "Report");
  XLSX.writeFile(wb, filename);
}
