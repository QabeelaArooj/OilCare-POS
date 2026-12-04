const express = require("express");
const router = express.Router();
const pool = require("../db");
const { isUserActive, isUserAdmin, requireActiveUser, requirePermission } = require("../middleware/auth");

router.get("/", requireActiveUser, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, client_id, name, username, email, role, status, is_active, permissions, created_at, updated_at FROM users ORDER BY id ASC"
    );
    res.json(result.rows);
  } catch (error) {
    console.error("Get users error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch users" });
  }
});

// Verify user login / switch eligibility (blocks inactive users on backend)
router.post("/verify-login", async (req, res) => {
  try {
    const { userId, clientId, pin } = req.body || {};
    let result;
    if (clientId) {
      result = await pool.query(
        "SELECT id, client_id, name, username, email, role, status, is_active, pin, permissions FROM users WHERE client_id = $1 LIMIT 1",
        [String(clientId)]
      );
    } else if (/^\d+$/.test(String(userId || ""))) {
      result = await pool.query(
        "SELECT id, client_id, name, username, email, role, status, is_active, pin, permissions FROM users WHERE id = $1 LIMIT 1",
        [Number(userId)]
      );
    }

    if (!result || result.rows.length === 0) {
      return res.json({ success: true, verified: true, offlineFallback: true });
    }

    const user = result.rows[0];
    if (!isUserActive(user)) {
      return res.status(403).json({
        success: false,
        verified: false,
        code: "USER_INACTIVE",
        message: "This account is inactive and cannot log in."
      });
    }

    if (user.pin && pin !== undefined && String(pin) !== String(user.pin)) {
      return res.status(401).json({
        success: false,
        verified: false,
        message: "Incorrect PIN for selected user."
      });
    }

    const { pin: _omitPin, ...safeUser } = user;
    res.json({ success: true, verified: true, user: safeUser });
  } catch (error) {
    console.error("Verify login error:", error.message);
    res.status(500).json({ success: false, message: "Login verification failed" });
  }
});

// Create user (enforces unique email/username and admin permission)
router.post("/", requirePermission("users"), async (req, res) => {
  try {
    const u = req.body || {};
    const name = String(u.name || "").trim();
    if (!name) {
      return res.status(400).json({ success: false, message: "User full name is required" });
    }

    const clientId = String(u.client_id || u.id || `user-${Date.now()}`).trim();
    const emailVal = u.email && String(u.email).trim() ? String(u.email).trim().toLowerCase() : null;
    const usernameVal = u.username && String(u.username).trim() ? String(u.username).trim() : null;
    const statusVal = u.status === "Inactive" ? "Inactive" : "Active";

    if (emailVal) {
      const dupEmail = await pool.query(
        "SELECT client_id FROM users WHERE LOWER(email) = LOWER($1) AND COALESCE(client_id, '') <> $2 LIMIT 1",
        [emailVal, clientId]
      );
      if (dupEmail.rows.length > 0) {
        return res.status(409).json({ success: false, message: "A user with this email already exists." });
      }
    }

    if (usernameVal) {
      const dupUsername = await pool.query(
        "SELECT client_id FROM users WHERE LOWER(username) = LOWER($1) AND COALESCE(client_id, '') <> $2 LIMIT 1",
        [usernameVal, clientId]
      );
      if (dupUsername.rows.length > 0) {
        return res.status(409).json({ success: false, message: "This username is already taken." });
      }
    }

    const result = await pool.query(
      `INSERT INTO users (
        client_id, name, username, email, role, status, is_active, pin, permissions, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, CURRENT_TIMESTAMP)
      ON CONFLICT (client_id) WHERE client_id IS NOT NULL DO UPDATE SET
        name = EXCLUDED.name,
        username = EXCLUDED.username,
        email = EXCLUDED.email,
        role = EXCLUDED.role,
        status = EXCLUDED.status,
        is_active = EXCLUDED.is_active,
        pin = COALESCE(EXCLUDED.pin, users.pin),
        permissions = EXCLUDED.permissions,
        updated_at = CURRENT_TIMESTAMP
      RETURNING id, client_id, name, username, email, role, status, is_active, permissions`,
      [
        clientId,
        name,
        usernameVal,
        emailVal,
        u.role || "User 1",
        statusVal,
        statusVal === "Active",
        u.pin ? String(u.pin).trim() : null,
        JSON.stringify(u.permissions || {})
      ]
    );

    if (result.rows.length === 0) {
      const current = await pool.query(`SELECT ${USER_FIELDS} FROM users WHERE client_id = $1 LIMIT 1`, [clientId]);
      return res.status(200).json({ success: true, user: current.rows[0], skippedOlderUpdate: true });
    }

    res.status(201).json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error("Save user error:", error.message);
    res.status(500).json({ success: false, message: "Failed to save user", error: error.message });
  }
});

// Edit user (preserves id & client_id, checks duplicates, protects primary Admin)
router.put("/:clientId", requirePermission("users"), async (req, res) => {
  try {
    const clientId = String(req.params.clientId || "").trim();
    const u = req.body || {};
    const name = String(u.name || "").trim();
    if (!name) {
      return res.status(400).json({ success: false, message: "User name is required" });
    }

    const existing = await pool.query(
      "SELECT id, client_id, role, status, is_active FROM users WHERE client_id = $1 OR id::text = $1 LIMIT 1",
      [clientId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const target = existing.rows[0];
    const isPrimaryAdmin = target.client_id === "user-1" || target.id === 1;
    const statusVal = u.status === "Inactive" ? "Inactive" : "Active";

    if (isPrimaryAdmin && statusVal === "Inactive") {
      return res.status(400).json({
        success: false,
        message: "Primary Admin account cannot be deactivated."
      });
    }

    const emailVal = u.email && String(u.email).trim() ? String(u.email).trim().toLowerCase() : null;
    const usernameVal = u.username && String(u.username).trim() ? String(u.username).trim() : null;

    if (emailVal) {
      const dupEmail = await pool.query(
        "SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1",
        [emailVal, target.id]
      );
      if (dupEmail.rows.length) {
        return res.status(409).json({ success: false, message: "Email already belongs to another user." });
      }
    }
    if (usernameVal) {
      const dupUsername = await pool.query(
        "SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1",
        [usernameVal, target.id]
      );
      if (dupUsername.rows.length) {
        return res.status(409).json({ success: false, message: "Username already belongs to another user." });
      }
    }

    const updated = await pool.query(
      `UPDATE users
       SET name = $1,
           username = $2,
           email = $3,
           role = $4,
           status = $5,
           is_active = $6,
           permissions = $7::jsonb,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING id, client_id, name, username, email, role, status, is_active, permissions`,
      [
        name,
        usernameVal,
        emailVal,
        u.role || target.role,
        statusVal,
        statusVal === "Active",
        JSON.stringify(u.permissions || {}),
        target.id
      ]
    );

    res.json({ success: true, user: updated.rows[0] });
  } catch (error) {
    console.error("Update user error:", error.message);
    res.status(500).json({ success: false, message: "Failed to update user" });
  }
});

// Toggle Active / Inactive status with Primary Admin protection
router.patch("/:clientId/status", requirePermission("users"), async (req, res) => {
  try {
    const clientId = String(req.params.clientId || "").trim();
    const nextStatus = req.body?.status === "Inactive" ? "Inactive" : "Active";

    const existing = await pool.query(
      "SELECT id, client_id, role, status, is_active FROM users WHERE client_id = $1 OR id::text = $1 LIMIT 1",
      [clientId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const target = existing.rows[0];
    const isPrimaryAdmin = target.client_id === "user-1" || target.id === 1;
    if (isPrimaryAdmin && nextStatus === "Inactive") {
      return res.status(400).json({
        success: false,
        message: "Primary Admin account is protected and cannot be deactivated."
      });
    }

    if (isUserAdmin(target) && nextStatus === "Inactive") {
      const otherActiveAdmins = await pool.query(
        "SELECT id FROM users WHERE id <> $1 AND is_active = TRUE AND LOWER(role) IN ('admin', 'admin / manager')",
        [target.id]
      );
      if (otherActiveAdmins.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Cannot deactivate the only active Admin account."
        });
      }
    }

    const result = await pool.query(
      `UPDATE users
       SET status = $1, is_active = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING id, client_id, name, username, email, role, status, is_active, permissions`,
      [nextStatus, nextStatus === "Active", target.id]
    );

    res.json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error("Status change error:", error.message);
    res.status(500).json({ success: false, message: "Failed to change user status" });
  }
});

router.get("/notifications", requireActiveUser, async (req, res) => {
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
