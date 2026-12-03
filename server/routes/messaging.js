const express = require("express");
const router = express.Router();

/**
 * Send SMS through configured provider (Twilio or Custom HTTP Webhook).
 * Never claims delivery unless the external SMS provider responds with success.
 */
router.post("/send", async (req, res) => {
  try {
    const { to, message, smsSettings } = req.body || {};
    const phone = String(to || "").trim();
    const text = String(message || "").trim();

    if (!phone || !text) {
      return res.status(400).json({
        success: false,
        delivered: false,
        message: "Recipient phone number and invoice message text are required."
      });
    }

    const cfg = smsSettings || {};
    const provider = cfg.provider || (process.env.TWILIO_ACCOUNT_SID ? "twilio" : "disabled");

    if (provider === "disabled" || !provider) {
      return res.status(400).json({
        success: false,
        delivered: false,
        provider: "disabled",
        message: "SMS provider is not configured. Go to Settings -> WhatsApp & SMS to configure Twilio or a Custom SMS Gateway."
      });
    }

    if (provider === "twilio") {
      const accountSid = cfg.twilioSid || process.env.TWILIO_ACCOUNT_SID;
      const authToken = cfg.twilioToken || process.env.TWILIO_AUTH_TOKEN;
      const fromNumber = cfg.senderId || process.env.TWILIO_FROM_NUMBER;

      if (!accountSid || !authToken || !fromNumber) {
        return res.status(400).json({
          success: false,
          delivered: false,
          message: "Twilio Account SID, Auth Token, and Sender Number are required."
        });
      }

      const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
      const params = new URLSearchParams({
        To: phone,
        From: fromNumber,
        Body: text
      });

      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body: params.toString()
        }
      );

      const payload = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({
          success: false,
          delivered: false,
          message: payload.message || "Twilio rejected the SMS request.",
          details: payload
        });
      }

      return res.json({
        success: true,
        delivered: true,
        provider: "twilio",
        sid: payload.sid,
        status: payload.status,
        message: `SMS accepted by Twilio (SID: ${payload.sid}).`
      });
    }

    if (provider === "custom_webhook") {
      const webhookUrl = String(cfg.webhookUrl || "").trim();
      if (!webhookUrl || !/^https?:\/\//i.test(webhookUrl)) {
        return res.status(400).json({
          success: false,
          delivered: false,
          message: "Valid Custom SMS Gateway HTTP/HTTPS URL is required."
        });
      }

      const headers = { "Content-Type": "application/json" };
      if (cfg.apiKey) {
        headers["Authorization"] = `Bearer ${cfg.apiKey}`;
        headers["X-API-Key"] = cfg.apiKey;
      }

      const response = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: phone,
          from: cfg.senderId || "BizManager",
          message: text
        })
      });

      const bodyText = await response.text();
      if (!response.ok) {
        return res.status(response.status).json({
          success: false,
          delivered: false,
          message: `SMS Gateway returned HTTP ${response.status}: ${bodyText.slice(0, 200)}`
        });
      }

      return res.json({
        success: true,
        delivered: true,
        provider: "custom_webhook",
        message: "SMS accepted by configured SMS gateway.",
        gatewayResponse: bodyText.slice(0, 300)
      });
    }

    return res.status(400).json({
      success: false,
      delivered: false,
      message: `Unsupported SMS provider: ${provider}`
    });
  } catch (error) {
    console.error("SMS send error:", error.message);
    res.status(500).json({
      success: false,
      delivered: false,
      message: `SMS request failed: ${error.message}`
    });
  }
});

module.exports = router;
