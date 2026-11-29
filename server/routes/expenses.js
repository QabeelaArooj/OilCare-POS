
const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get all expenses
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM expenses ORDER BY id DESC"
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Get expenses error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch expenses"
    });
  }
});

// Add expense
router.post("/", async (req, res) => {
  try {
    const {
      title,
      category,
      amount,
      payment_method,
      expense_date,
      description
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Expense title is required"
      });
    }

    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid expense amount is required"
      });
    }

    const result = await pool.query(
      `INSERT INTO expenses
        (title, category, amount, payment_method, expense_date, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        title.trim(),
        category || null,
        Number(amount),
        payment_method || "Cash",
        expense_date || null,
        description || null
      ]
    );

    res.status(201).json({
      success: true,
      message: "Expense added successfully",
      expense: result.rows[0]
    });
  } catch (error) {
    console.error("Add expense error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to add expense"
    });
  }
});

module.exports = router;
