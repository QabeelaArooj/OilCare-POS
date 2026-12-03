const express = require("express");
const net = require("node:net");
const router = express.Router();

/**
 * Build raw ESC/POS byte buffer for thermal receipt printing, paper cut, and cash drawer kick.
 */
function buildEscPosPayload({ lines = [], boldHeader = true, autoCut = false, openCashDrawer = false, extraLines = 3 }) {
  const chunks = [];
  // ESC @ (Initialize printer)
  chunks.push(Buffer.from([0x1b, 0x40]));

  lines.forEach((line, idx) => {
    const isHeader = idx === 0 && boldHeader;
    if (isHeader) {
      chunks.push(Buffer.from([0x1b, 0x45, 0x01])); // Bold ON
    }
    chunks.push(Buffer.from(`${String(line)}\n`, "utf8"));
    if (isHeader) {
      chunks.push(Buffer.from([0x1b, 0x45, 0x00])); // Bold OFF
    }
  });

  const feedCount = Math.max(0, Math.min(10, Number(extraLines || 0)));
  if (feedCount > 0) {
    chunks.push(Buffer.from("\n".repeat(feedCount), "utf8"));
  }

  // GS V 66 0 (Partial/Full Cut)
  if (autoCut) {
    chunks.push(Buffer.from([0x1d, 0x56, 0x42, 0x00]));
  }

  // ESC p 0 25 250 (Open cash drawer pulse on pin 2)
  if (openCashDrawer) {
    chunks.push(Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]));
  }

  return Buffer.concat(chunks);
}

function sendTcpEscPos(host, port, buffer, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };

    socket.setTimeout(timeoutMs);
    socket.on("timeout", () => finish(new Error(`Connection timed out to ${host}:${port}`)));
    socket.on("error", (err) => finish(err));

    socket.connect(port, host, () => {
      socket.write(buffer, (writeErr) => {
        if (writeErr) return finish(writeErr);
        socket.end(() => finish(null));
      });
    });
  });
}

// Probe whether a network ESC/POS thermal printer is reachable
router.post("/status", async (req, res) => {
  const { host, port = 9100 } = req.body || {};
  const cleanHost = String(host || "").trim();
  const cleanPort = Number(port || 9100);

  if (!cleanHost) {
    return res.json({
      connected: false,
      mode: "browser",
      message: "No network ESC/POS thermal printer IP configured. Browser print dialog works for standard printing, while hardware paper-cut and cash-drawer signals require a connected ESC/POS network printer (port 9100)."
    });
  }

  try {
    await sendTcpEscPos(cleanHost, cleanPort, Buffer.from([0x1b, 0x40]), 3000);
    return res.json({
      connected: true,
      mode: "escpos_tcp",
      message: `ESC/POS printer reachable at ${cleanHost}:${cleanPort}. Auto-cut and cash-drawer commands are active.`
    });
  } catch (error) {
    return res.json({
      connected: false,
      mode: "browser",
      message: `ESC/POS printer unreachable at ${cleanHost}:${cleanPort} (${error.message}).`
    });
  }
});

// Send ESC/POS receipt + optional auto-cut + cash drawer kick to network thermal printer
router.post("/escpos", async (req, res) => {
  const {
    host,
    port = 9100,
    lines = [],
    copies = 1,
    boldHeader = true,
    autoCut = false,
    openCashDrawer = false,
    extraLines = 3
  } = req.body || {};

  const cleanHost = String(host || "").trim();
  const cleanPort = Number(port || 9100);

  if (!cleanHost) {
    return res.status(400).json({
      success: false,
      printed: false,
      message: "ESC/POS printer IP address is not configured in Print Settings. Hardware cut/drawer commands cannot execute without a connected ESC/POS bridge."
    });
  }

  try {
    const copyCount = Math.max(1, Math.min(5, Number(copies || 1)));
    for (let i = 0; i < copyCount; i++) {
      const payload = buildEscPosPayload({
        lines,
        boldHeader,
        autoCut,
        // Only kick cash drawer once on first copy
        openCashDrawer: openCashDrawer && i === 0,
        extraLines
      });
      await sendTcpEscPos(cleanHost, cleanPort, payload, 5000);
    }

    return res.json({
      success: true,
      printed: true,
      message: `Sent ${copyCount} ESC/POS copy/copies to ${cleanHost}:${cleanPort}.`
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      printed: false,
      message: `ESC/POS print failed (${cleanHost}:${cleanPort}): ${error.message}`
    });
  }
});

module.exports = router;
