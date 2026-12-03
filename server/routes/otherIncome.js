const express = require("express");
const router = express.Router();
const pool = require("../db");

router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM other_income ORDER BY income_date DESC, id DESC"
    );
    res.json(result.rows);
  } catch (error) {
    console.error("Get other income error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch other income" });
  }
});

router.post("/", async (req, res) => {
  try {
    const {
      id,
      client_id,
      income_type,
      incomeType,
      amount,
      income_date,
      date,
      description,
      payment_method,
      method,
      reference_number,
      created_by_id,
      created_by_name
    } = req.body;

    const typeVal = String(income_type || incomeType || "").trim();
    const amt = Number(amount);

    if (!typeVal) {
      return res.status(400).json({ success: false, message: "Income type is required" });
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: "Valid amount is required" });
    }

    const clientId = String(client_id || id || `inc-${Date.now()}`);
    const result = await pool.query(
      `INSERT INTO other_income (
        client_id, income_type, amount, income_date, description,
        payment_method, reference_number, created_by_id, created_by_name
      ) VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9)
      ON CONFLICT (client_id) DO UPDATE SET
        income_type = EXCLUDED.income_type,
        amount = EXCLUDED.amount,
        income_date = EXCLUDED.income_date,
        description = EXCLUDED.description,
        payment_method = EXCLUDED.payment_method,
        reference_number = EXCLUDED.reference_number
      RETURNING *`,
      [
        clientId,
        typeVal,
        amt,
        income_date || date || null,
        description || null,
        payment_method || method || "Cash",
        reference_number || null,
        created_by_id ? String(created_by_id) : null,
        created_by_name || null
      ]
    );

    res.status(201).json({ success: true, record: result.rows[0] });
  } catch (error) {
    console.error("Save other income error:", error.message);
    res.status(500).json({ success: false, message: "Failed to save other income" });
  }
});

router.delete("/:clientId", async (req, res) => {
  try {
    await pool.query("DELETE FROM other_income WHERE client_id = $1", [req.params.clientId]);
    res.json({ success: true });
  } catch (error) {
    console.error("Delete other income error:", error.message);
    res.status(500).json({ success: false, message: "Failed to delete other income" });
  }
});

module.exports = router;
