
const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get all suppliers
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM suppliers ORDER BY id DESC"
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Get suppliers error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch suppliers"
    });
  }
});

// Add or sync supplier
router.post("/", async (req, res) => {
  try {
    const {
      id,
      client_id,
      name,
      company_name,
      phone,
      email,
      address
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Supplier name is required"
      });
    }

    const uniqueClientId = String(client_id || id || "").trim() || null;

    let result;

    if (uniqueClientId) {
      result = await pool.query(
        `INSERT INTO suppliers
          (client_id, name, company_name, phone, email, address)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           name = EXCLUDED.name,
           company_name = EXCLUDED.company_name,
           phone = EXCLUDED.phone,
           email = EXCLUDED.email,
           address = EXCLUDED.address
         RETURNING *`,
        [
          uniqueClientId,
          name.trim(),
          company_name || null,
          phone || null,
          email || null,
          address || null
        ]
      );
    } else {
      result = await pool.query(
        `INSERT INTO suppliers
          (name, company_name, phone, email, address)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          name.trim(),
          company_name || null,
          phone || null,
          email || null,
          address || null
        ]
      );
    }

    res.status(201).json({
      success: true,
      message: "Supplier saved successfully",
      supplier: result.rows[0]
    });
  } catch (error) {
    console.error("Save supplier error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to save supplier"
    });
  }
});

module.exports = router;
