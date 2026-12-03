const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get business settings
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM business_settings ORDER BY id ASC LIMIT 1"
    );
    res.json({ success: true, settings: result.rows[0] || null });
  } catch (error) {
    console.error("Get settings error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch settings" });
  }
});

// Save or update business settings
router.put("/", async (req, res) => {
  try {
    const s = req.body || {};
    const clientId = String(s.client_id || s.id || "business-settings-main");

    const result = await pool.query(
      `INSERT INTO business_settings (
        client_id, business_type, business_name, email, phone, address,
        currency, logo_data, enabled_modules, optional_fields,
        print_settings, sms_settings, setup_completed, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9::jsonb, $10::jsonb,
        $11::jsonb, $12::jsonb, $13, CURRENT_TIMESTAMP
      )
      ON CONFLICT (client_id) DO UPDATE SET
        business_type = EXCLUDED.business_type,
        business_name = EXCLUDED.business_name,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone,
        address = EXCLUDED.address,
        currency = EXCLUDED.currency,
        logo_data = EXCLUDED.logo_data,
        enabled_modules = EXCLUDED.enabled_modules,
        optional_fields = EXCLUDED.optional_fields,
        print_settings = EXCLUDED.print_settings,
        sms_settings = EXCLUDED.sms_settings,
        setup_completed = EXCLUDED.setup_completed,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        clientId,
        s.businessType || s.business_type || "Oil Change Business",
        s.businessName || s.business_name || "BizManager Store",
        s.email || null,
        s.phone || null,
        s.address || null,
        s.currency || "PKR (Rs.)",
        s.logoData || s.logo_data || null,
        JSON.stringify(s.enabledModules || s.enabled_modules || {}),
        JSON.stringify(s.optionalFields || s.optional_fields || {}),
        JSON.stringify(s.printSettings || s.print_settings || {}),
        JSON.stringify(s.smsSettings || s.sms_settings || {}),
        Boolean(s.setupCompleted ?? s.setup_completed ?? false)
      ]
    );

    res.json({ success: true, settings: result.rows[0] });
  } catch (error) {
    console.error("Save settings error:", error.message);
    res.status(500).json({ success: false, message: "Failed to save settings" });
  }
});

module.exports = router;
