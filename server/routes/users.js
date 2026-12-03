const express = require("express");
const router = express.Router();
const pool = require("../db");

router.get("/", async (req, res) => {
  try {
    const result = await pool.query("SELECT id, client_id, name, email, role, status, is_active, permissions, created_at, updated_at FROM users ORDER BY id ASC");
    res.json(result.rows);
  } catch (error) {
    console.error("Get users error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch users" });
  }
});

router.post("/", async (req, res) => {
  try {
    const u = req.body;
    if (!u.name?.trim()) {
      return res.status(400).json({ success: false, message: "User name is required" });
    }
    const clientId = String(u.client_id || u.id || `user-${Date.now()}`);
    const emailVal = u.email && String(u.email).trim() ? String(u.email).trim() : null;

    const result = await pool.query(
      `INSERT INTO users (
        client_id, name, email, role, status, is_active, permissions, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, CURRENT_TIMESTAMP)
      ON CONFLICT (client_id) WHERE client_id IS NOT NULL DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        role = EXCLUDED.role,
        status = EXCLUDED.status,
        is_active = EXCLUDED.is_active,
        permissions = EXCLUDED.permissions,
        updated_at = CURRENT_TIMESTAMP
      RETURNING id, client_id, name, email, role, status, is_active, permissions`,
      [
        clientId,
        u.name.trim(),
        emailVal,
        u.role || "User 1",
        u.status || "Active",
        (u.status || "Active") === "Active",
        JSON.stringify(u.permissions || {})
      ]
    );
    res.status(201).json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error("Save user error:", error.message);
    res.status(500).json({ success: false, message: "Failed to save user" });
  }
});

router.get("/notifications", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM activity_notifications ORDER BY created_at DESC LIMIT 200"
    );
    res.json(result.rows);
  } catch (error) {
    console.error("Get notifications error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch notifications" });
  }
});

module.exports = router;
