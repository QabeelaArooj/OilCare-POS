
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
require("dotenv").config();

const pool = require("./db");

const customersRouter = require("./routes/customers");
const syncRouter = require("./routes/sync");
const purchasesRouter = require("./routes/purchases");
const productsRouter = require("./routes/products");
const suppliersRouter = require("./routes/suppliers");
const expensesRouter = require("./routes/expenses");
const vehiclesRouter = require("./routes/vehicles");

const {
  sendBackupEmail,
  startDailyBackup
} = require("./backup");

const app = express();

app.use(cors());
app.use(express.json());

// Home route
app.get("/", (req, res) => {
  res.json({
    message: "OilCare POS Backend is running!",
    status: "Success"
  });
});

// Database health check
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "OK",
      database: "Connected to Neon PostgreSQL"
    });
  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      status: "Error",
      database: "Not connected"
    });
  }
});

// Existing APIs
app.use("/api/customers", customersRouter);
app.use("/api/sync", syncRouter);
app.use("/api/purchases", purchasesRouter);
app.use("/api/products", productsRouter);
app.use("/api/suppliers", suppliersRouter);
app.use("/api/expenses", expensesRouter);
app.use("/api/vehicles", vehiclesRouter);

// Manual backup email endpoint
app.post("/api/backup/run", async (req, res) => {
  const secret = process.env.BACKUP_SECRET;
  const providedSecret = req.get("x-backup-secret") || "";

  if (!secret) {
    return res.status(503).json({
      success: false,
      message: "Backup secret is not configured"
    });
  }

  const expected = Buffer.from(secret);
  const received = Buffer.from(providedSecret);

  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  ) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }

  try {
    const result = await sendBackupEmail();

    res.json({
      success: true,
      message: "Backup email sent successfully",
      ...result
    });
  } catch (error) {
    console.error("Manual backup failed:", error);

    res.status(500).json({
      success: false,
      message: "Backup email failed",
      error: error.message
    });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`OilCare POS Server running on port ${PORT}`);

  startDailyBackup();
});
