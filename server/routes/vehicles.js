
const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get all vehicles
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM vehicles ORDER BY id DESC"
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Get vehicles error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch vehicles"
    });
  }
});

// Add or update vehicle using client_id
router.post("/", async (req, res) => {
  try {
    const {
      id,
      client_id,
      customer_id,
      vehicle_name,
      registration_number,
      model,
      year
    } = req.body;

    if (!vehicle_name || !vehicle_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Vehicle name is required"
      });
    }

    const uniqueClientId = String(client_id || id || "").trim();

    if (!uniqueClientId) {
      return res.status(400).json({
        success: false,
        message: "Vehicle client ID is required"
      });
    }

    const result = await pool.query(
      `INSERT INTO vehicles
        (client_id, customer_id, vehicle_name,
         registration_number, model, year)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (client_id) WHERE client_id IS NOT NULL
       DO UPDATE SET
         customer_id = EXCLUDED.customer_id,
         vehicle_name = EXCLUDED.vehicle_name,
         registration_number = EXCLUDED.registration_number,
         model = EXCLUDED.model,
         year = EXCLUDED.year
       RETURNING *`,
      [
        uniqueClientId,
        customer_id || null,
        vehicle_name.trim(),
        registration_number || null,
        model || null,
        year ? Number(year) : null
      ]
    );

    res.status(201).json({
      success: true,
      message: "Vehicle saved successfully",
      vehicle: result.rows[0]
    });
  } catch (error) {
    console.error("Save vehicle error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to save vehicle"
    });
  }
});

module.exports = router;
