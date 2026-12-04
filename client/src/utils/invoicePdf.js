import { money, number } from "./finance.js";
import { normalizeInvoiceForPrint } from "./printTemplate.js";

const MM_TO_PT = 72 / 25.4;

// WinAnsi character widths (in 1/1000 em) for standard Helvetica & Helvetica-Bold
const HELV_WIDTHS = {
  " ": 278, "!": 278, '"': 355, "#": 556, "$": 556, "%": 889, "&": 667, "'": 191,
  "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556, "7": 556,
  "8": 556, "9": 556, ":": 278, ";": 278, "<": 584, "=": 584, ">": 584, "?": 556,
  "@": 1015, "A": 667, "B": 667, "C": 722, "D": 722, "E": 667, "F": 611, "G": 778,
  "H": 722, "I": 278, "J": 500, "K": 667, "L": 556, "M": 833, "N": 722, "O": 778,
  "P": 667, "Q": 778, "R": 722, "S": 667, "T": 611, "U": 722, "V": 667, "W": 944,
  "X": 667, "Y": 667, "Z": 611, "[": 278, "\\": 278, "]": 278, "^": 469, "_": 556,
  "`": 333, "a": 556, "b": 556, "c": 500, "d": 556, "e": 556, "f": 278, "g": 556,
  "h": 556, "i": 222, "j": 222, "k": 500, "l": 222, "m": 833, "n": 556, "o": 556,
  "p": 556, "q": 556, "r": 333, "s": 500, "t": 278, "u": 556, "v": 500, "w": 722,
  "x": 500, "y": 500, "z": 500, "{": 334, "|": 260, "}": 334, "~": 584
};

function sanitizePdfText(value) {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u20A8/g, "Rs.")
    .replace(/\u00B7/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfLiteral(str) {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function encodeWinAnsiBytes(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    bytes[i] = code <= 255 ? code : 0x20;
  }
  return bytes;
}

function measureTextWidth(text, fontSize, isBold = false, isMono = false) {
  const clean = sanitizePdfText(text);
  if (!clean) return 0;
  if (isMono) {
    return clean.length * 0.6 * fontSize;
  }
  let sum = 0;
  const boldFactor = isBold ? 1.04 : 1;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    sum += HELV_WIDTHS[ch] || 556;
  }
  return (sum / 1000) * fontSize * boldFactor;
}

function wrapTextLines(text, maxWidthPt, fontSize, isBold = false, isMono = false) {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];
  if (maxWidthPt <= 8) return [clean];

  const words = clean.split(" ");
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureTextWidth(candidate, fontSize, isBold, isMono) <= maxWidthPt) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
    }

    if (measureTextWidth(word, fontSize, isBold, isMono) <= maxWidthPt) {
      current = word;
    } else {
      // Break overly long single tokens (e.g., long SKUs/serials)
      let chunk = "";
      for (const ch of word) {
        if (measureTextWidth(chunk + ch, fontSize, isBold, isMono) <= maxWidthPt) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }

  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function hexToRgb(hex) {
  const clean = String(hex || "#111827").replace("#", "");
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return [r / 255, g / 255, b / 255];
}

function fmtPt(n) {
  return Number(n).toFixed(2);
}

async function loadLogoJpeg(logoData) {
  if (!logoData || typeof document === "undefined" || typeof Image === "undefined") {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 240;
        const srcW = img.naturalWidth || img.width || 120;
        const srcH = img.naturalHeight || img.height || 120;
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const jpegUrl = canvas.toDataURL("image/jpeg", 0.92);
        const base64 = jpegUrl.split(",")[1];
        if (!base64) return resolve(null);
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve({ bytes, width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = logoData;
  });
}

class PdfPageCanvas {
  constructor(widthPt, heightPt, isMono) {
    this.widthPt = widthPt;
    this.heightPt = heightPt;
    this.isMono = isMono;
    this.cmds = [];
  }

  // Top-down y coordinate helper (y=0 at top of page)
  py(yTop) {
    return this.heightPt - yTop;
  }

  setFillRgb(r, g, b) {
    this.cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  }

  setStrokeRgb(r, g, b) {
    this.cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  }

  fillRect(x, yTop, w, h, rgb) {
    this.cmds.push("q");
    this.setFillRgb(...rgb);
    this.cmds.push(`${fmtPt(x)} ${fmtPt(this.py(yTop + h))} ${fmtPt(w)} ${fmtPt(h)} re f`);
    this.cmds.push("Q");
  }

  strokeRect(x, yTop, w, h, rgb, lineWidth = 0.6) {
    this.cmds.push("q");
    this.setStrokeRgb(...rgb);
    this.cmds.push(`${fmtPt(lineWidth)} w`);
    this.cmds.push(`${fmtPt(x)} ${fmtPt(this.py(yTop + h))} ${fmtPt(w)} ${fmtPt(h)} re S`);
    this.cmds.push("Q");
  }

  drawLine(x1, yTop1, x2, yTop2, rgb = [0.82, 0.85, 0.9], lineWidth = 0.6, dashed = false) {
    this.cmds.push("q");
    this.setStrokeRgb(...rgb);
    this.cmds.push(`${fmtPt(lineWidth)} w`);
    if (dashed) this.cmds.push("[3 2] 0 d");
    this.cmds.push(`${fmtPt(x1)} ${fmtPt(this.py(yTop1))} m ${fmtPt(x2)} ${fmtPt(this.py(yTop2))} l S`);
    this.cmds.push("Q");
  }

  drawText(text, x, baselineTopY, { size = 10, bold = false, color = [0.07, 0.1, 0.16], align = "left" } = {}) {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const fontKey = bold ? "F2" : "F1";
    const width = measureTextWidth(clean, size, bold, this.isMono);
    let drawX = x;
    if (align === "right") drawX = x - width;
    else if (align === "center") drawX = x - width / 2;

    this.cmds.push("q");
    this.setFillRgb(...color);
    this.cmds.push("BT");
    this.cmds.push(`/${fontKey} ${fmtPt(size)} Tf`);
    this.cmds.push(`1 0 0 1 ${fmtPt(drawX)} ${fmtPt(this.py(baselineTopY))} Tm`);
    this.cmds.push(`(${escapePdfLiteral(clean)}) Tj`);
    this.cmds.push("ET");
    this.cmds.push("Q");
  }

  drawImage(name, x, yTop, w, h) {
    this.cmds.push("q");
    this.cmds.push(`${fmtPt(w)} 0 0 ${fmtPt(h)} ${fmtPt(x)} ${fmtPt(this.py(yTop + h))} cm`);
    this.cmds.push(`/${name} Do`);
    this.cmds.push("Q");
  }

  toStreamString() {
    return this.cmds.join("\n");
  }
}

function buildPdfBinary({ pages, isMono, logoImage }) {
  const regularFont = isMono ? "Courier" : "Helvetica";
  const boldFont = isMono ? "Courier-Bold" : "Helvetica-Bold";

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3: Font F1 (Regular)
  // 4: Font F2 (Bold)
  // 5: Image XObject Im1 (optional)
  // Then for each page: Page object + Content stream object
  const hasLogo = Boolean(logoImage?.bytes?.length);
  const firstPageObjId = hasLogo ? 6 : 5;
  const pageObjIds = [];
  const objects = [];

  const setObj = (id, bodyBytesOrStr) => {
    objects[id] = bodyBytesOrStr;
  };

  setObj(3, `<< /Type /Font /Subtype /Type1 /BaseFont /${regularFont} /Encoding /WinAnsiEncoding >>`);
  setObj(4, `<< /Type /Font /Subtype /Type1 /BaseFont /${boldFont} /Encoding /WinAnsiEncoding >>`);

  if (hasLogo) {
    const header = encodeStr(
      `<< /Type /XObject /Subtype /Image /Width ${logoImage.width} /Height ${logoImage.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoImage.bytes.length} >>\nstream\n`
    );
    const footer = encodeStr("\nendstream");
    setObj(5, concatBytes(header, logoImage.bytes, footer));
  }

  const fontResource = hasLogo
    ? `<< /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> >>`
    : `<< /Font << /F1 3 0 R /F2 4 0 R >> >>`;

  pages.forEach((page, idx) => {
    const pageId = firstPageObjId + idx * 2;
    const contentId = pageId + 1;
    pageObjIds.push(pageId);

    const streamBytes = encodeWinAnsiBytes(page.toStreamString());
    const contentObj = concatBytes(
      encodeStr(`<< /Length ${streamBytes.length} >>\nstream\n`),
      streamBytes,
      encodeStr("\nendstream")
    );
    setObj(contentId, contentObj);
    setObj(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmtPt(page.widthPt)} ${fmtPt(page.heightPt)}] /Resources ${fontResource} /Contents ${contentId} 0 R >>`
    );
  });

  setObj(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  setObj(2, `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>`);

  const chunks = [encodeStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  let offset = chunks[0].length;
  const offsets = [0];

  for (let id = 1; id < objects.length; id++) {
    offsets[id] = offset;
    const body = typeof objects[id] === "string" ? encodeStr(objects[id]) : objects[id];
    const prefix = encodeStr(`${id} 0 obj\n`);
    const suffix = encodeStr("\nendobj\n");
    chunks.push(prefix, body, suffix);
    offset += prefix.length + body.length + suffix.length;
  }

  const xrefStart = offset;
  const xrefLines = [`xref\n0 ${objects.length}\n0000000000 65535 f \n`];
  for (let id = 1; id < objects.length; id++) {
    xrefLines.push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  xrefLines.push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);
  chunks.push(encodeStr(xrefLines.join("")));

  return concatBytes(...chunks);
}

function encodeStr(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const a of arrays) {
    out.set(a, pos);
    pos += a.length;
  }
  return out;
}

function renderA4InvoicePages(data, logoImage) {
  const { ps, cur } = data;
  const isCustomRegular = ps.paperSize === "Custom";
  const widthMm = isCustomRegular ? Math.max(100, number(ps.customWidthMm) || 210) : 210;
  const heightMm = isCustomRegular ? Math.max(120, number(ps.customHeightMm) || 297) : 297;
  const pageW = widthMm * MM_TO_PT;
  const pageH = heightMm * MM_TO_PT;
  const marginPt = Math.max(8, Math.min(25, number(ps.marginMm) || 10)) * MM_TO_PT;
  const contentW = pageW - marginPt * 2;
  const isMono = false;
  const accent = hexToRgb(data.themeAccent);
  const dark = [0.09, 0.13, 0.2];
  const muted = [0.39, 0.45, 0.55];
  const border = [0.85, 0.88, 0.93];
  const headerBg = [0.95, 0.97, 0.99];

  const baseFont = Math.max(8.5, Math.min(13, number(ps.fontSizePx) ? number(ps.fontSizePx) * 0.78 : 9.5));
  const showLineDisc = ps.invoiceLayout === "Detailed" || data.items.some((it) => it.discount > 0);
  const copies = Math.max(1, Math.min(5, number(ps.numberOfCopies) || 1));

  // Column x boundaries (right-aligned numeric columns)
  const colTotalR = marginPt + contentW - 6;
  const colDiscR = showLineDisc ? colTotalR - 68 : colTotalR;
  const colPriceR = (showLineDisc ? colDiscR : colTotalR) - 64;
  const colQtyR = colPriceR - 48;
  const colItemL = marginPt + 6;
  const itemMaxW = Math.max(70, colQtyR - 24 - colItemL);

  const allPages = [];

  for (let copyIdx = 0; copyIdx < copies; copyIdx++) {
    const copyPages = [];
    let page = new PdfPageCanvas(pageW, pageH, isMono);
    copyPages.push(page);

    const bottomLimit = pageH - marginPt - 24;

    const drawHeader = (isContinuation) => {
      let y = marginPt;
      if (!isContinuation) {
        let textX = marginPt;
        let logoBottomY = y;
        if (logoImage) {
          const maxLogoH = 44;
          const maxLogoW = 58;
          const ratio = Math.min(maxLogoW / logoImage.width, maxLogoH / logoImage.height);
          const lw = logoImage.width * ratio;
          const lh = logoImage.height * ratio;
          page.drawImage("Im1", marginPt, y, lw, lh);
          textX = marginPt + lw + 10;
          logoBottomY = y + lh;
        }

        page.drawText(data.businessName, textX, y + 14, {
          size: 16,
          bold: true,
          color: accent
        });
        let infoY = y + 28;
        if (data.businessAddress) {
          for (const line of wrapTextLines(data.businessAddress, contentW * 0.52, 8.5, false, isMono)) {
            page.drawText(line, textX, infoY, { size: 8.5, color: muted });
            infoY += 11;
          }
        }
        if (data.businessPhone) {
          page.drawText(`Phone: ${data.businessPhone}`, textX, infoY, { size: 8.5, color: muted });
          infoY += 11;
        }
        if (data.businessEmail) {
          page.drawText(data.businessEmail, textX, infoY, { size: 8.5, color: muted });
          infoY += 11;
        }

        // Right-side INVOICE badge
        page.drawText("INVOICE", marginPt + contentW, y + 15, {
          size: 18,
          bold: true,
          color: dark,
          align: "right"
        });
        page.drawText(`#${data.invoiceNumber}`, marginPt + contentW, y + 30, {
          size: 10,
          bold: true,
          color: accent,
          align: "right"
        });
        if (copies > 1) {
          page.drawText(`Copy ${copyIdx + 1} of ${copies}`, marginPt + contentW, y + 42, {
            size: 8,
            color: muted,
            align: "right"
          });
        }

        y = Math.max(logoBottomY + 8, infoY + 4, y + 48);
        page.drawLine(marginPt, y, marginPt + contentW, y, accent, 1.2);
        y += 12;

        // Metadata box (Bill To + Invoice Details)
        const leftRows = [
          ["Customer", data.customer],
          ["Phone", data.customerPhone],
          ...(data.showVehicle ? [["Vehicle", data.vehicleDisplay]] : []),
          ...(data.showMileage ? [["Meter Reading", `${data.mileage} km`]] : []),
          ...(data.showNextOilChange ? [["Next Oil Change", `${data.nextOilChange} km`]] : [])
        ];
        const rightRows = [
          ["Invoice #", data.invoiceNumber],
          ["Date / Time", data.dateTime || "-"],
          ["Payment Method", data.paymentMethod],
          ...(data.paymentStatus ? [["Status", data.paymentStatus]] : [])
        ];

        const metaLines = Math.max(leftRows.length, rightRows.length);
        const metaH = metaLines * 14 + 14;
        page.fillRect(marginPt, y, contentW, metaH, [0.98, 0.99, 1]);
        page.strokeRect(marginPt, y, contentW, metaH, border, 0.6);

        const rightColX = marginPt + contentW * 0.54;
        leftRows.forEach(([lbl, val], idx) => {
          const ry = y + 15 + idx * 14;
          page.drawText(`${lbl}:`, marginPt + 10, ry, { size: 8.5, bold: true, color: muted });
          const maxValW = contentW * 0.52 - 86;
          const firstValLine = wrapTextLines(val, maxValW, 9, false, isMono)[0];
          page.drawText(firstValLine, marginPt + 84, ry, { size: 9, bold: true, color: dark });
        });
        rightRows.forEach(([lbl, val], idx) => {
          const ry = y + 15 + idx * 14;
          page.drawText(`${lbl}:`, rightColX, ry, { size: 8.5, bold: true, color: muted });
          page.drawText(val, marginPt + contentW - 10, ry, {
            size: 9,
            bold: true,
            color: dark,
            align: "right"
          });
        });

        y += metaH + 14;
      } else {
        page.drawText(`${data.businessName} — Invoice #${data.invoiceNumber} (Continued)`, marginPt, y + 11, {
          size: 10,
          bold: true,
          color: muted
        });
        y += 18;
        page.drawLine(marginPt, y, marginPt + contentW, y, border, 0.8);
        y += 10;
      }

      // Table Header
      const thHeight = 22;
      page.fillRect(marginPt, y, contentW, thHeight, headerBg);
      page.strokeRect(marginPt, y, contentW, thHeight, border, 0.6);
      const thTextY = y + 14;
      page.drawText("Item / Service", colItemL, thTextY, { size: 8.5, bold: true, color: dark });
      page.drawText("Qty", colQtyR, thTextY, { size: 8.5, bold: true, color: dark, align: "right" });
      page.drawText("Unit Price", colPriceR, thTextY, { size: 8.5, bold: true, color: dark, align: "right" });
      if (showLineDisc) {
        page.drawText("Discount", colDiscR, thTextY, { size: 8.5, bold: true, color: dark, align: "right" });
      }
      page.drawText("Total", colTotalR, thTextY, { size: 8.5, bold: true, color: dark, align: "right" });

      return y + thHeight;
    };

    let cursorY = drawHeader(false);
    const lineStep = baseFont + 3.5;

    data.items.forEach((it, idx) => {
      const wrappedName = wrapTextLines(it.product, itemMaxW, baseFont, false, isMono);
      const rowH = Math.max(20, wrappedName.length * lineStep + 8);

      if (cursorY + rowH > bottomLimit) {
        page = new PdfPageCanvas(pageW, pageH, isMono);
        copyPages.push(page);
        cursorY = drawHeader(true);
      }

      if (idx % 2 === 1) {
        page.fillRect(marginPt, cursorY, contentW, rowH, [0.99, 0.995, 1]);
      }

      const firstLineY = cursorY + 13;
      wrappedName.forEach((line, lIdx) => {
        page.drawText(line, colItemL, firstLineY + lIdx * lineStep, { size: baseFont, color: dark });
      });
      page.drawText(String(it.qty), colQtyR, firstLineY, { size: baseFont, color: dark, align: "right" });
      page.drawText(money(it.price, cur), colPriceR, firstLineY, { size: baseFont, color: dark, align: "right" });
      if (showLineDisc) {
        page.drawText(money(it.discount, cur), colDiscR, firstLineY, { size: baseFont, color: muted, align: "right" });
      }
      page.drawText(money(it.total, cur), colTotalR, firstLineY, {
        size: baseFont,
        bold: true,
        color: dark,
        align: "right"
      });

      cursorY += rowH;
      page.drawLine(marginPt, cursorY, marginPt + contentW, cursorY, [0.92, 0.94, 0.96], 0.4);
    });

    // Totals & Notes & Footer height estimate so it never splits/cuts off
    const notesLines = data.notes ? wrapTextLines(`Notes: ${data.notes}`, contentW * 0.48, 8.5, false, isMono) : [];
    const summaryH = Math.max(115, notesLines.length * 12 + 30) + 46;
    if (cursorY + summaryH > bottomLimit) {
      page = new PdfPageCanvas(pageW, pageH, isMono);
      copyPages.push(page);
      cursorY = drawHeader(true);
    }

    cursorY += 14;
    const totalsBoxW = Math.min(250, contentW * 0.46);
    const totalsBoxX = marginPt + contentW - totalsBoxW;

    if (notesLines.length > 0) {
      let ny = cursorY + 12;
      notesLines.forEach((nl) => {
        page.drawText(nl, marginPt + 4, ny, { size: 8.5, color: muted });
        ny += 12;
      });
    }

    const totalRows = [
      ["Subtotal", money(data.subtotal, cur), false],
      ["Discount", money(data.discount, cur), false],
      ["Grand Total", money(data.total, cur), true],
      ["Paid Amount", money(data.paid, cur), false],
      ["Remaining Balance", money(data.balance, cur), false],
      ["Payment Method", data.paymentMethod, false]
    ];

    const boxH = totalRows.length * 16 + 14;
    page.fillRect(totalsBoxX, cursorY, totalsBoxW, boxH, [0.98, 0.99, 1]);
    page.strokeRect(totalsBoxX, cursorY, totalsBoxW, boxH, border, 0.7);

    let ty = cursorY + 15;
    totalRows.forEach(([label, val, isGrand]) => {
      if (isGrand) {
        page.drawLine(totalsBoxX + 8, ty - 11, totalsBoxX + totalsBoxW - 8, ty - 11, dark, 0.7);
      }
      page.drawText(label, totalsBoxX + 10, ty, {
        size: isGrand ? 10.5 : 9,
        bold: isGrand,
        color: isGrand ? accent : muted
      });
      page.drawText(val, totalsBoxX + totalsBoxW - 10, ty, {
        size: isGrand ? 10.5 : 9,
        bold: true,
        color: isGrand ? accent : dark,
        align: "right"
      });
      ty += isGrand ? 18 : 15;
    });

    cursorY += boxH + 22;
    page.drawLine(marginPt, cursorY, marginPt + contentW, cursorY, border, 0.6, true);
    cursorY += 15;
    page.drawText(data.footerNote, marginPt + contentW / 2, cursorY, {
      size: 9.5,
      bold: Boolean(ps.boldText),
      color: dark,
      align: "center"
    });

    // Page numbers across this copy
    copyPages.forEach((pg, idx) => {
      pg.drawText(
        `Page ${idx + 1} of ${copyPages.length}`,
        marginPt + contentW / 2,
        pageH - marginPt + 10,
        { size: 8, color: muted, align: "center" }
      );
    });

    allPages.push(...copyPages);
  }

  return allPages;
}

function renderThermalReceiptPages(data, logoImage) {
  const { ps, cur } = data;
  let widthMm = 80;
  if (ps.paperSize === "2 inch") widthMm = 58;
  else if (ps.paperSize === "3 inch") widthMm = 80;
  else if (ps.paperSize === "4 inch") widthMm = 104;
  else if (ps.paperSize === "Custom") widthMm = Math.max(40, number(ps.customWidthMm) || 80);

  const pageW = widthMm * MM_TO_PT;
  const marginPt = Math.max(2, Math.min(12, number(ps.marginMm) || 4)) * MM_TO_PT;
  const contentW = pageW - marginPt * 2;
  const centerX = pageW / 2;
  const isMono = Boolean(ps.textPrinting);
  const baseFont = Math.max(7, Math.min(11, (number(ps.fontSizePx) || 12) * (widthMm <= 60 ? 0.62 : 0.72)));
  const lineStep = baseFont + 3;
  const showLineDisc = ps.invoiceLayout === "Detailed" && widthMm >= 72;
  const copies = Math.max(1, Math.min(5, number(ps.numberOfCopies) || 1));

  const accent = hexToRgb(data.themeAccent);
  const dark = [0.05, 0.05, 0.05];
  const muted = [0.3, 0.34, 0.4];
  const dashColor = [0.55, 0.58, 0.62];

  // Column layout tuned for thermal width
  const colTotalR = marginPt + contentW;
  const colDiscR = showLineDisc ? colTotalR - (widthMm >= 95 ? 48 : 38) : colTotalR;
  const colPriceR = (showLineDisc ? colDiscR : colTotalR) - (widthMm >= 95 ? 48 : 38);
  const colQtyR = colPriceR - (widthMm >= 95 ? 36 : 28);
  const colItemL = marginPt;
  const itemMaxW = Math.max(40, colQtyR - 14 - colItemL);

  const renderCopyPass = (targetPage) => {
    let y = marginPt + 6;
    const draw = Boolean(targetPage);

    if (logoImage) {
      const maxLogo = widthMm <= 60 ? 34 : 44;
      const ratio = Math.min(maxLogo / logoImage.width, maxLogo / logoImage.height);
      const lw = logoImage.width * ratio;
      const lh = logoImage.height * ratio;
      if (draw) targetPage.drawImage("Im1", centerX - lw / 2, y, lw, lh);
      y += lh + 6;
    }

    for (const line of wrapTextLines(data.businessName, contentW, baseFont + 2.5, true, isMono)) {
      if (draw) {
        targetPage.drawText(line, centerX, y + baseFont + 1, {
          size: baseFont + 2.5,
          bold: Boolean(ps.boldText),
          color: accent,
          align: "center"
        });
      }
      y += baseFont + 5;
    }

    const headerLines = [
      data.businessAddress,
      data.businessPhone ? `Phone: ${data.businessPhone}` : "",
      data.businessEmail
    ].filter(Boolean);

    for (const hText of headerLines) {
      for (const line of wrapTextLines(hText, contentW, baseFont - 0.5, false, isMono)) {
        if (draw) {
          targetPage.drawText(line, centerX, y + baseFont - 1, {
            size: baseFont - 0.5,
            color: muted,
            align: "center"
          });
        }
        y += lineStep - 1;
      }
    }

    y += 3;
    if (draw) targetPage.drawLine(marginPt, y, marginPt + contentW, y, dashColor, 0.6, true);
    y += 10;

    const metaPairs = [
      ["Invoice #:", data.invoiceNumber],
      ["Date/Time:", data.dateTime || "-"],
      ["Customer:", data.customer],
      ["Phone:", data.customerPhone],
      ...(data.showVehicle ? [["Vehicle:", data.vehicleDisplay]] : []),
      ...(data.showMileage ? [["Meter:", `${data.mileage} km`]] : []),
      ...(data.showNextOilChange ? [["Next Oil:", `${data.nextOilChange} km`]] : [])
    ];

    metaPairs.forEach(([k, v]) => {
      const labelW = measureTextWidth(k, baseFont, false, isMono) + 6;
      const valLines = wrapTextLines(v, Math.max(40, contentW - labelW), baseFont, true, isMono);
      if (draw) targetPage.drawText(k, marginPt, y, { size: baseFont, color: muted });
      valLines.forEach((vl, lIdx) => {
        if (draw) {
          targetPage.drawText(vl, marginPt + contentW, y + lIdx * lineStep, {
            size: baseFont,
            bold: true,
            color: dark,
            align: "right"
          });
        }
      });
      y += valLines.length * lineStep;
    });

    y += 1;
    if (draw) targetPage.drawLine(marginPt, y, marginPt + contentW, y, dashColor, 0.6, true);
    y += 10;

    // Items header
    if (draw) {
      targetPage.drawText("Item", colItemL, y, { size: baseFont - 0.5, bold: true, color: dark });
      targetPage.drawText("Qty", colQtyR, y, { size: baseFont - 0.5, bold: true, color: dark, align: "right" });
      targetPage.drawText("Price", colPriceR, y, { size: baseFont - 0.5, bold: true, color: dark, align: "right" });
      if (showLineDisc) {
        targetPage.drawText("Disc", colDiscR, y, { size: baseFont - 0.5, bold: true, color: dark, align: "right" });
      }
      targetPage.drawText("Total", colTotalR, y, { size: baseFont - 0.5, bold: true, color: dark, align: "right" });
    }
    y += 4;
    if (draw) targetPage.drawLine(marginPt, y, marginPt + contentW, y, [0.8, 0.8, 0.8], 0.4);
    y += 10;

    data.items.forEach((it) => {
      const wrapped = wrapTextLines(it.product, itemMaxW, baseFont - 0.5, false, isMono);
      if (draw) {
        wrapped.forEach((line, lIdx) => {
          targetPage.drawText(line, colItemL, y + lIdx * lineStep, { size: baseFont - 0.5, color: dark });
        });
        targetPage.drawText(String(it.qty), colQtyR, y, { size: baseFont - 0.5, color: dark, align: "right" });
        targetPage.drawText(money(it.price, cur), colPriceR, y, { size: baseFont - 0.5, color: dark, align: "right" });
        if (showLineDisc) {
          targetPage.drawText(money(it.discount, cur), colDiscR, y, {
            size: baseFont - 0.5,
            color: muted,
            align: "right"
          });
        }
        targetPage.drawText(money(it.total, cur), colTotalR, y, {
          size: baseFont - 0.5,
          bold: true,
          color: dark,
          align: "right"
        });
      }
      y += wrapped.length * lineStep + 2;
    });

    if (draw) targetPage.drawLine(marginPt, y, marginPt + contentW, y, dashColor, 0.6, true);
    y += 11;

    const totalRows = [
      ["Subtotal", money(data.subtotal, cur), false],
      ["Discount", money(data.discount, cur), false],
      ["Grand Total", money(data.total, cur), true],
      ["Paid Amount", money(data.paid, cur), false],
      ["Remaining Balance", money(data.balance, cur), false],
      ["Payment Method", data.paymentMethod, false]
    ];

    totalRows.forEach(([lbl, val, isGrand]) => {
      if (isGrand) {
        if (draw) targetPage.drawLine(marginPt, y - 9, marginPt + contentW, y - 9, dark, 0.7);
        y += 2;
      }
      if (draw) {
        targetPage.drawText(lbl, marginPt, y, {
          size: isGrand ? baseFont + 1.5 : baseFont,
          bold: isGrand,
          color: dark
        });
        targetPage.drawText(val, marginPt + contentW, y, {
          size: isGrand ? baseFont + 1.5 : baseFont,
          bold: isGrand || lbl === "Paid Amount",
          color: dark,
          align: "right"
        });
      }
      y += isGrand ? lineStep + 3 : lineStep;
    });

    if (data.notes) {
      y += 2;
      for (const nl of wrapTextLines(`Notes: ${data.notes}`, contentW, baseFont - 0.5, false, isMono)) {
        if (draw) targetPage.drawText(nl, marginPt, y, { size: baseFont - 0.5, color: muted });
        y += lineStep - 1;
      }
    }

    y += 2;
    if (draw) targetPage.drawLine(marginPt, y, marginPt + contentW, y, dashColor, 0.6, true);
    y += 12;

    for (const fl of wrapTextLines(data.footerNote, contentW, baseFont, Boolean(ps.boldText), isMono)) {
      if (draw) {
        targetPage.drawText(fl, centerX, y, {
          size: baseFont,
          bold: Boolean(ps.boldText),
          color: dark,
          align: "center"
        });
      }
      y += lineStep;
    }

    y += Math.max(0, Math.min(10, number(ps.extraLinesAtEnd) || 0)) * 6 + marginPt;
    return y;
  };

  const pages = [];
  for (let i = 0; i < copies; i++) {
    const neededH = renderCopyPass(null);
    const pageH = Math.max(120 * MM_TO_PT, Math.min(14400, neededH));
    const page = new PdfPageCanvas(pageW, pageH, isMono);
    renderCopyPass(page);
    pages.push(page);
  }
  return pages;
}

export async function generateInvoicePdfBytes(invoice, settings) {
  const data = normalizeInvoiceForPrint(invoice, settings);
  const logoImage = await loadLogoJpeg(data.logoData);
  const isRegular = data.ps.printerType === "Regular Printer";
  const pages = isRegular
    ? renderA4InvoicePages(data, logoImage)
    : renderThermalReceiptPages(data, logoImage);
  const isMono = !isRegular && Boolean(data.ps.textPrinting);

  const bytes = buildPdfBinary({ pages, isMono, logoImage });
  const safeNum = String(data.invoiceNumber || "Invoice").replace(/[^a-zA-Z0-9_-]/g, "-");
  return {
    bytes,
    filename: `Invoice-${safeNum}.pdf`,
    pageCount: pages.length
  };
}

export async function saveInvoiceAsPdf(invoice, settings) {
  const { bytes, filename, pageCount } = await generateInvoicePdfBytes(invoice, settings);
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, filename, pageCount };
}
