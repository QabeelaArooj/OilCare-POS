const express = require("express");
const cors = require("cors");
const crypto = require("node:crypto");
require("dotenv").config();

const pool = require("./db");
const customersRouter = require("./routes/customers");
const syncRouter = require("./routes/sync");
const purchasesRouter = require("./routes/purchases");
const productsRouter = require("./routes/products");
const suppliersRouter = require("./routes/suppliers");
const expensesRouter = require("./routes/expenses");
const vehiclesRouter = require("./routes/vehicles");
const { sendBackupEmail, startDailyBackup } = require("./backup");

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.get("/", (req, res) => {
  res.json({ message: "OilCare POS Backend is running!", status: "Success" });
});

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", database: "Connected to Neon PostgreSQL" });
  } catch (error) {
    console.error("Health check failed:", error.message);
    res.status(500).json({ status: "Error", database: "Not connected" });
  }
});

// Existing APIs remain connected.
app.use("/api/customers", customersRouter);
app.use("/api/sync", syncRouter);
app.use("/api/purchases", purchasesRouter);
app.use("/api/products", productsRouter);
app.use("/api/suppliers", suppliersRouter);
app.use("/api/expenses", expensesRouter);
app.use("/api/vehicles", vehiclesRouter);

// Protected manual email-backup endpoint.
app.post("/api/backup/run", async (req, res) => {
  const secret = process.env.BACKUP_SECRET;
  const supplied = req.get("x-backup-secret") || "";

  if (!secret) {
    return res.status(503).json({
      success: false,
      message: "BACKUP_SECRET is not configured on the server."
    });
  }

  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    return res.status(401).json({ success: false, message: "Unauthorized backup request." });
  }

  try {
    const result = await sendBackupEmail();
    return res.json({
      success: true,
      message: "OilCare database backup email sent successfully.",
      ...result
    });
  } catch (error) {
    console.error("Manual backup failed:", error.message);
    return res.status(500).json({
      success: false,
      message: "Backup email failed after retry attempts.",
      error: error.message
    });
  }
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`OilCare POS Server running on port ${PORT}`);
  startDailyBackup();
});

function shutdown(signal) {
  console.log(`${signal} received. Closing OilCare server...`);
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
