const express = require("express");
const router = express.Router();
const pool = require("../db");

router.get("/", async (req, res) => {
  try {
    const loansResult = await pool.query("SELECT * FROM loans ORDER BY received_date DESC, id DESC");
    const instResult = await pool.query("SELECT * FROM loan_installments ORDER BY installment_number ASC, id ASC");
    res.json({
      success: true,
      loans: loansResult.rows,
      installments: instResult.rows
    });
  } catch (error) {
    console.error("Get loans error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch loans" });
  }
});

router.post("/", async (req, res) => {
  try {
    const l = req.body;
    const clientId = String(l.client_id || l.id || `loan-${Date.now()}`);
    const amt = Number(l.loan_amount ?? l.amount);
    if (!l.lender_name?.trim() && !l.lender?.trim()) {
      return res.status(400).json({ success: false, message: "Lender name is required" });
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: "Valid loan amount is required" });
    }

    const result = await pool.query(
      `INSERT INTO loans (
        client_id, lender_name, loan_amount, received_date, loan_type,
        payment_method, description, total_installments, remaining_amount,
        status, created_by_id, created_by_name
      ) VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (client_id) DO UPDATE SET
        lender_name = EXCLUDED.lender_name,
        loan_amount = EXCLUDED.loan_amount,
        received_date = EXCLUDED.received_date,
        loan_type = EXCLUDED.loan_type,
        payment_method = EXCLUDED.payment_method,
        description = EXCLUDED.description,
        total_installments = EXCLUDED.total_installments,
        remaining_amount = EXCLUDED.remaining_amount,
        status = EXCLUDED.status
      RETURNING *`,
      [
        clientId,
        String(l.lender_name || l.lender).trim(),
        amt,
        l.received_date || l.date || null,
        l.loan_type || l.loanType || "Business Loan",
        l.payment_method || l.method || "Cash",
        l.description || null,
        Number(l.total_installments || l.installments || 1),
        Number(l.remaining_amount ?? l.remaining ?? amt),
        l.status || "Active",
        l.created_by_id ? String(l.created_by_id) : null,
        l.created_by_name || null
      ]
    );
    res.status(201).json({ success: true, loan: result.rows[0] });
  } catch (error) {
    console.error("Save loan error:", error.message);
    res.status(500).json({ success: false, message: "Failed to save loan" });
  }
});

module.exports = router;
