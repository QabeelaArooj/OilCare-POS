const pool = require("../db");

/**
 * Resolve acting user from request headers (`x-user-client-id` or `x-user-id`).
 * Rejects explicitly inactive users with HTTP 403 so frontend tampering cannot bypass deactivation.
 */
async function resolveActingUser(req) {
  const rawClientId = String(req.get("x-user-client-id") || "").trim();
  const rawUserId = String(req.get("x-user-id") || "").trim();

  if (!rawClientId && !rawUserId) {
    return { found: false, user: null };
  }

  let result;
  if (rawClientId) {
    result = await pool.query(
      `SELECT id, client_id, name, username, email, role, status, is_active, permissions
       FROM users WHERE client_id = $1 LIMIT 1`,
      [rawClientId]
    );
  }

  if ((!result || result.rows.length === 0) && /^\d+$/.test(rawUserId)) {
    result = await pool.query(
      `SELECT id, client_id, name, username, email, role, status, is_active, permissions
       FROM users WHERE id = $1 LIMIT 1`,
      [Number(rawUserId)]
    );
  }

  if (!result || result.rows.length === 0) {
    return { found: false, user: null };
  }

  return { found: true, user: result.rows[0] };
}

function isUserActive(user) {
  if (!user) return false;
  if (user.is_active === false) return false;
  if (String(user.status || "Active").toLowerCase() === "inactive") return false;
  return true;
}

function isUserAdmin(user) {
  if (!user) return false;
  const r = String(user.role || "").toLowerCase();
  return r === "admin" || r === "admin / manager" || Boolean(user.permissions?.users);
}

/**
 * Middleware: blocks requests from deactivated users.
 */
function requireActiveUser(req, res, next) {
  resolveActingUser(req)
    .then(({ found, user }) => {
      if (found && !isUserActive(user)) {
        return res.status(403).json({
          success: false,
          code: "USER_INACTIVE",
          message: "Your user account is inactive. Contact an Administrator to reactivate it."
        });
      }
      req.actingUser = user || null;
      next();
    })
    .catch((err) => {
      console.error("Auth check error:", err.message);
      res.status(500).json({ success: false, message: "Authorization check failed" });
    });
}

/**
 * Middleware: requires active user with a specific permission (or Admin role).
 */
function requirePermission(permKey) {
  return (req, res, next) => {
    resolveActingUser(req)
      .then(({ found, user }) => {
        if (found && !isUserActive(user)) {
          return res.status(403).json({
            success: false,
            code: "USER_INACTIVE",
            message: "Your user account is inactive. Access denied."
          });
        }
        if (found && !isUserAdmin(user) && !user.permissions?.[permKey]) {
          return res.status(403).json({
            success: false,
            code: "FORBIDDEN",
            message: `Permission "${permKey}" is required for this action.`
          });
        }
        req.actingUser = user || null;
        next();
      })
      .catch((err) => {
        console.error("Permission check error:", err.message);
        res.status(500).json({ success: false, message: "Authorization check failed" });
      });
  };
}

module.exports = {
  resolveActingUser,
  isUserActive,
  isUserAdmin,
  requireActiveUser,
  requirePermission
};
