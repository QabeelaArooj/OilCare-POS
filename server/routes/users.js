const express = require("express");
const router = express.Router();
const pool = require("../db");

const USER_FIELDS = `id, client_id, name, email, role,
  CASE WHEN is_active = false OR LOWER(COALESCE(status, 'Active')) = 'inactive' THEN 'Inactive' ELSE 'Active' END AS status,
  (CASE WHEN is_active = false OR LOWER(COALESCE(status, 'Active')) = 'inactive' THEN false ELSE true END) AS is_active,
  pin, permissions, created_at,
  to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at`;

const parseIsoOrNow = (val) => {
  if (val) {
    const ms = Date.parse(val);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return new Date().toISOString();
};

const nullIfEmpty = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s ? s : null;
};

router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`SELECT ${USER_FIELDS} FROM users ORDER BY id ASC`);
    res.json(result.rows);
  } catch (error) {
    console.error("Get users error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch users" });
  }
});

router.post("/", async (req, res) => {
  try {
    const u = req.body || {};
    const name = String(u.name || "").trim();
    if (!name) {
      return res.status(400).json({ success: false, message: "User name is required" });
    }

    const clientId = String(u.client_id || u.id || `user-${Date.now()}`);
    const emailVal = nullIfEmpty(u.email);
    const pinVal = nullIfEmpty(u.pin);
    if (pinVal && !/^\d{4}$/.test(pinVal)) {
      return res.status(400).json({ success: false, message: "PIN must be 4 digits" });
    }

    const isPrimary = clientId === "user-1";
    const isActive = isPrimary
      ? true
      : u.is_active !== false && String(u.status || "Active").toLowerCase() !== "inactive";
    const statusVal = isActive ? "Active" : "Inactive";
    const updatedAtIso = parseIsoOrNow(u.updatedAt || u.updated_at);

    // Check duplicate email belonging to a different user
    if (emailVal) {
      const dupEmail = await pool.query(
        "SELECT id, client_id FROM users WHERE LOWER(email) = LOWER($1) AND COALESCE(client_id, id::text) <> $2 LIMIT 1",
        [emailVal, clientId]
      );
      if (dupEmail.rows.length > 0) {
        return res.status(409).json({ success: false, message: "Email is already assigned to another user" });
      }
    }

    const result = await pool.query(
      `INSERT INTO users (
        client_id, name, email, role, status, is_active, pin, permissions, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, ($9::timestamptz AT TIME ZONE 'UTC'))
      ON CONFLICT (client_id) WHERE client_id IS NOT NULL DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        role = EXCLUDED.role,
        status = EXCLUDED.status,
        is_active = EXCLUDED.is_active,
        pin = EXCLUDED.pin,
        permissions = EXCLUDED.permissions,
        updated_at = EXCLUDED.updated_at
      WHERE users.updated_at IS NULL OR EXCLUDED.updated_at >= users.updated_at
      RETURNING ${USER_FIELDS}`,
      [
        clientId,
        name,
        emailVal,
        u.role || "User 1",
        statusVal,
        isActive,
        pinVal,
        JSON.stringify(u.permissions || {}),
        updatedAtIso
      ]
    );

    if (result.rows.length === 0) {
      const current = await pool.query(`SELECT ${USER_FIELDS} FROM users WHERE client_id = $1 LIMIT 1`, [clientId]);
      return res.status(200).json({ success: true, user: current.rows[0], skippedOlderUpdate: true });
    }

    res.status(201).json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error("Save user error:", error.message);
    res.status(500).json({ success: false, message: "Failed to save user" });
  }
});

router.patch("/:clientId/status", async (req, res) => {
  try {
    const clientId = String(req.params.clientId || "").trim();
    if (!clientId) {
      return res.status(400).json({ success: false, message: "User ID is required" });
    }
    if (clientId === "user-1") {
      return res.status(403).json({ success: false, message: "Primary Admin account cannot be deactivated" });
    }

    const nextActive =
      req.body?.is_active !== false && String(req.body?.status || "Active").toLowerCase() !== "inactive";
    const statusVal = nextActive ? "Active" : "Inactive";
    const updatedAtIso = parseIsoOrNow(req.body?.updatedAt || req.body?.updated_at);

    const result = await pool.query(
      `UPDATE users
       SET status = $1,
           is_active = $2,
           updated_at = ($3::timestamptz AT TIME ZONE 'UTC')
       WHERE (client_id = $4 OR id::text = $4)
         AND (updated_at IS NULL OR ($3::timestamptz AT TIME ZONE 'UTC') >= updated_at)
       RETURNING ${USER_FIELDS}`,
      [statusVal, nextActive, updatedAtIso, clientId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "User not found or newer cloud update exists" });
    }
    res.json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error("Update user status error:", error.message);
    res.status(500).json({ success: false, message: "Failed to update user status" });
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
