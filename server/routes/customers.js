const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get all customers
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM customers ORDER BY id DESC"
    );

    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch customers" });
  }
});

// Add customer
router.post("/", async (req, res) => {
  try {
    const { name, phone, address } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        message: "Customer name is required"
      });
    }

    const result = await pool.query(
      `INSERT INTO customers (name, phone, address)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name.trim(), phone || null, address || null]
    );

    res.status(201).json({
      message: "Customer added successfully",
      customer: result.rows[0]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to add customer" });
  }
});

module.exports = router;