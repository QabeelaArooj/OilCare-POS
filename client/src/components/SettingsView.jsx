import { useState } from "react";
import {
  BUSINESS_TYPES,
  MODULE_META,
  OPTIONAL_FIELD_META
} from "../config/businessTemplates";
import { API_BASE } from "../utils/invoiceShare";
import { buildPrintableHtml } from "../utils/printTemplate";
import { Field, SelectField, ToggleSwitch } from "./UI";

export function SettingsView({
  settings,
  onSaveSettings,
  activeUser,
  onUpdateProfile,
  onOpenChangePin,
  syncStatus,
  onManualSync,
  onExportBackup,
  onImportBackup,
  flash,
  initialTab = "business"
}) {
  const [tab, setTab] = useState(initialTab);
  const [draft, setDraft] = useState(() => structuredClone(settings));
  const [profileName, setProfileName] = useState(activeUser?.name || "");
  const [profileEmail, setProfileEmail] = useState(activeUser?.email || "");
  const [printerProbeResult, setPrinterProbeResult] = useState(null);
  const [probingPrinter, setProbingPrinter] = useState(false);

  const updateDraft = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const updatePrint = (patch) =>
    setDraft((prev) => ({
      ...prev,
      printSettings: { ...prev.printSettings, ...patch }
    }));
  const updateSms = (patch) =>
    setDraft((prev) => ({
      ...prev,
      smsSettings: { ...prev.smsSettings, ...patch }
    }));

  const applyBusinessPreset = (businessType, preserveDetails = true) => {
    const preset = BUSINESS_TYPES[businessType] || BUSINESS_TYPES["Other Business"];
    setDraft((prev) => ({
      ...prev,
      businessType,
      businessName: preserveDetails ? prev.businessName : preset.label,
      enabledModules: { ...preset.enabledModules },
      optionalFields: { ...preset.optionalFields }
    }));
    flash(`Applied ${businessType} recommended modules & optional fields. Click Save Settings to persist.`);
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      return flash("Logo image should be smaller than 500 KB.");
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateDraft({ logoData: String(reader.result || "") });
    };
    reader.readAsDataURL(file);
  };

  const testEscPosPrinter = async () => {
    setProbingPrinter(true);
    setPrinterProbeResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/print/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          host: draft.printSettings?.escposHost || "",
          port: Number(draft.printSettings?.escposPort || 9100)
        })
      });
      const data = await res.json();
      setPrinterProbeResult(data);
    } catch (error) {
      setPrinterProbeResult({
        connected: false,
        message: `Local backend print bridge unreachable (${error.message}).`
      });
    } finally {
      setProbingPrinter(false);
    }
  };

  const sampleInvoice = {
    id: "INV-PREVIEW-101",
    invoice_number: "INV-101",
    date: new Date().toISOString().slice(0, 10),
    dateTime: new Date().toLocaleString(),
    customer: "Ahmed Ali",
    phone: "0300-1234567",
    vehicle: "LEA-2024 (Honda Civic)",
    mileage: 45200,
    nextOilChange: 50200,
    paymentMethod: "Cash",
    subtotal: 6500,
    discount: 500,
    total: 6000,
    paid: 6000,
    items: [
      { product: "Sample Product / Service A", qty: 1, price: 5000, discount: 0, total: 5000 },
      { product: "Filter / Add-on B", qty: 1, price: 1500, discount: 0, total: 1500 }
    ]
  };

  return (
    <div className="settings-shell">
      <div className="tabs-bar">
        {[
          { id: "business", label: "Business Setup" },
          { id: "features", label: "Optional Features & Modules" },
          { id: "print", label: "Print Settings & Preview" },
          { id: "messaging", label: "WhatsApp & SMS" },
          { id: "profile", label: "My Profile & PIN" },
          { id: "sync", label: "Offline Sync & Backup" }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab-pill ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "business" && (
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>Business Type & Company Details</h3>
              <p>Configure BizManager for your exact industry and company branding.</p>
            </div>
            <span className="pill">{draft.businessType}</span>
          </div>

          <div className="form-grid">
            <SelectField
              label="Business Type"
              value={draft.businessType}
              allowEmpty={false}
              onChange={(v) => applyBusinessPreset(v, true)}
              options={Object.keys(BUSINESS_TYPES)}
            />
            <Field
              label="Business / Shop Name *"
              value={draft.businessName}
              onChange={(v) => updateDraft({ businessName: v })}
              placeholder="e.g. Al-Madina Traders"
            />
            <Field
              label="Business Email"
              value={draft.email}
              onChange={(v) => updateDraft({ email: v })}
              placeholder="business@email.com"
            />
            <Field
              label="Phone Number"
              value={draft.phone}
              onChange={(v) => updateDraft({ phone: v })}
              placeholder="0300-0000000"
            />
            <Field
              label="Business Address"
              value={draft.address}
              onChange={(v) => updateDraft({ address: v })}
              placeholder="Shop #, Street, City"
            />
            <SelectField
              label="Currency"
              value={draft.currency}
              allowEmpty={false}
              onChange={(v) => updateDraft({ currency: v })}
              options={["PKR (Rs.)", "USD ($)", "AED (Rs.)"]}
            />
          </div>

          <div className="logo-upload-row">
            <div>
              <b>Company Logo (Printed on Invoices)</b>
              <p className="muted">Upload PNG/JPG logo (max 500 KB). Stored offline in browser & synced.</p>
              <div className="actions" style={{ marginTop: 8 }}>
                <input type="file" accept="image/*" onChange={handleLogoUpload} />
                {draft.logoData && (
                  <button type="button" className="btn danger small" onClick={() => updateDraft({ logoData: "" })}>
                    Remove Logo
                  </button>
                )}
              </div>
            </div>
            {draft.logoData && (
              <img src={draft.logoData} alt="Company Logo" className="settings-logo-preview" />
            )}
          </div>

          <div className="actions" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                if (!draft.businessName?.trim()) return flash("Business name is required.");
                onSaveSettings({ ...draft, setupCompleted: true });
                flash("Business settings saved permanently.");
              }}
            >
              Save Business Settings
            </button>
            <button
              type="button"
              className="btn light"
              onClick={() => applyBusinessPreset(draft.businessType, true)}
            >
              Reset Modules & Fields to {draft.businessType} Defaults
            </button>
          </div>
        </section>
      )}

      {tab === "features" && (
        <>
          <section className="form-panel">
            <div className="panel-head">
              <div>
                <h3>Optional Business Fields</h3>
                <p>Turn ON only what your business needs. Turned-OFF fields stay hidden across all forms & invoices.</p>
              </div>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  onSaveSettings(draft);
                  flash("Optional field configuration saved permanently.");
                }}
              >
                Save Feature Settings
              </button>
            </div>
            <div className="toggles-grid">
              {OPTIONAL_FIELD_META.map((item) => (
                <ToggleSwitch
                  key={item.key}
                  label={item.label}
                  description={item.desc}
                  checked={Boolean(draft.optionalFields?.[item.key])}
                  onChange={(val) =>
                    updateDraft({
                      optionalFields: { ...draft.optionalFields, [item.key]: val }
                    })
                  }
                />
              ))}
            </div>
          </section>

          <section className="form-panel">
            <div className="panel-head">
              <div>
                <h3>Active Business Modules</h3>
                <p>Enable or disable navigation modules for this workspace.</p>
              </div>
            </div>
            <div className="toggles-grid">
              {MODULE_META.map((mod) => (
                <ToggleSwitch
                  key={mod.key}
                  label={mod.label}
                  description={`Show ${mod.label} in sidebar & dashboard`}
                  checked={draft.enabledModules?.[mod.key] !== false}
                  onChange={(val) =>
                    updateDraft({
                      enabledModules: { ...draft.enabledModules, [mod.key]: val }
                    })
                  }
                />
              ))}
            </div>
            <div style={{ marginTop: 16 }}>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  onSaveSettings(draft);
                  flash("Modules & optional features saved permanently.");
                }}
              >
                Save All Customizations
              </button>
            </div>
          </section>
        </>
      )}

      {tab === "print" && (
        <div className="print-settings-layout">
          <section className="form-panel">
            <div className="panel-head">
              <div>
                <h3>Professional Print Settings</h3>
                <p>Configure Regular & Thermal Printers, layouts, paper sizes, and ESC/POS hardware options.</p>
              </div>
            </div>

            <div className="form-grid">
              <SelectField
                label="Printer Type"
                value={draft.printSettings?.printerType || "Thermal Printer"}
                allowEmpty={false}
                onChange={(v) => updatePrint({ printerType: v })}
                options={["Thermal Printer", "Regular Printer"]}
              />
              <SelectField
                label="Paper Size"
                value={draft.printSettings?.paperSize || "3 inch"}
                allowEmpty={false}
                onChange={(v) => updatePrint({ paperSize: v })}
                options={["2 inch", "3 inch", "4 inch", "Custom"]}
              />
              {draft.printSettings?.paperSize === "Custom" && (
                <>
                  <Field
                    label="Paper Width (mm)"
                    type="number"
                    value={draft.printSettings?.customWidthMm ?? 80}
                    onChange={(v) => updatePrint({ customWidthMm: Number(v) })}
                  />
                  <Field
                    label="Paper Height (mm)"
                    type="number"
                    value={draft.printSettings?.customHeightMm ?? 297}
                    onChange={(v) => updatePrint({ customHeightMm: Number(v) })}
                  />
                </>
              )}
              <Field
                label="Default Printer Label / Name"
                value={draft.printSettings?.defaultPrinterName || ""}
                onChange={(v) => updatePrint({ defaultPrinterName: v })}
                placeholder="e.g. Epson TM-T88V / HP LaserJet"
              />
              <SelectField
                label="Invoice Layout"
                value={draft.printSettings?.invoiceLayout || "Standard"}
                allowEmpty={false}
                onChange={(v) => updatePrint({ invoiceLayout: v })}
                options={["Standard", "Detailed", "Compact"]}
              />
              <SelectField
                label="Invoice Theme"
                value={draft.printSettings?.invoiceTheme || "Modern"}
                allowEmpty={false}
                onChange={(v) => updatePrint({ invoiceTheme: v })}
                options={["Modern", "Classic", "Minimal", "Thermal Bold"]}
              />
              <Field
                label="Font Size (px)"
                type="number"
                value={draft.printSettings?.fontSizePx ?? 12}
                onChange={(v) => updatePrint({ fontSizePx: Number(v) })}
              />
              <Field
                label="Print Margins (mm)"
                type="number"
                value={draft.printSettings?.marginMm ?? 4}
                onChange={(v) => updatePrint({ marginMm: Number(v) })}
              />
              <Field
                label="Extra Lines at End"
                type="number"
                value={draft.printSettings?.extraLinesAtEnd ?? 3}
                onChange={(v) => updatePrint({ extraLinesAtEnd: Number(v) })}
              />
              <Field
                label="Number of Copies"
                type="number"
                value={draft.printSettings?.numberOfCopies ?? 1}
                onChange={(v) => updatePrint({ numberOfCopies: Number(v) })}
              />
              <Field
                label="Invoice Footer Note"
                value={draft.printSettings?.footerNote || ""}
                onChange={(v) => updatePrint({ footerNote: v })}
              />
            </div>

            <div className="toggles-grid" style={{ marginTop: 12 }}>
              <ToggleSwitch
                label="Text Printing (Monospace Receipt)"
                description="Use crisp monospace receipt formatting"
                checked={Boolean(draft.printSettings?.textPrinting)}
                onChange={(v) => updatePrint({ textPrinting: v })}
              />
              <ToggleSwitch
                label="Bold Text Styling"
                description="Bold company header and footer text"
                checked={Boolean(draft.printSettings?.boldText)}
                onChange={(v) => updatePrint({ boldText: v })}
              />
              <ToggleSwitch
                label="Show Company Logo on Invoice"
                description="Include uploaded company logo on printed bills"
                checked={draft.printSettings?.showLogo !== false}
                onChange={(v) => updatePrint({ showLogo: v })}
              />
              <ToggleSwitch
                label="Auto Cut Paper After Printing"
                description="Requires connected ESC/POS network thermal printer"
                checked={Boolean(draft.printSettings?.autoCutPaper)}
                onChange={(v) => updatePrint({ autoCutPaper: v })}
              />
              <ToggleSwitch
                label="Open Cash Drawer After Printing"
                description="Sends drawer kick pulse via ESC/POS bridge"
                checked={Boolean(draft.printSettings?.openCashDrawer)}
                onChange={(v) => updatePrint({ openCashDrawer: v })}
              />
            </div>

            <div className="subpanel" style={{ marginTop: 16 }}>
              <h4>ESC/POS Hardware Bridge (Thermal Cut & Cash Drawer)</h4>
              <p className="muted">
                Browsers alone cannot cut thermal paper or kick a cash drawer. Enter your LAN/bridge thermal printer IP (port 9100) to enable direct ESC/POS hardware commands.
              </p>
              <div className="form-grid">
                <Field
                  label="Thermal Printer IP Address"
                  value={draft.printSettings?.escposHost || ""}
                  onChange={(v) => updatePrint({ escposHost: v })}
                  placeholder="e.g. 192.168.1.200 (leave blank for browser print)"
                />
                <Field
                  label="ESC/POS TCP Port"
                  type="number"
                  value={draft.printSettings?.escposPort ?? 9100}
                  onChange={(v) => updatePrint({ escposPort: Number(v) })}
                />
              </div>
              <div className="actions">
                <button type="button" className="btn light" onClick={testEscPosPrinter} disabled={probingPrinter}>
                  {probingPrinter ? "Checking Printer..." : "Test ESC/POS Hardware Connection"}
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    onSaveSettings(draft);
                    flash("Print settings saved permanently.");
                  }}
                >
                  Save Print Settings
                </button>
              </div>
              {printerProbeResult && (
                <div className={`notice ${printerProbeResult.connected ? "" : "warn-notice"}`} style={{ marginTop: 10 }}>
                  {printerProbeResult.message}
                </div>
              )}
            </div>
          </section>

          <aside className="panel preview-panel">
            <div className="panel-head">
              <div>
                <h3>Live Invoice Preview</h3>
                <p>Updates immediately as you change print settings</p>
              </div>
              <span className="pill">{draft.printSettings?.paperSize}</span>
            </div>
            <div className="invoice-preview-frame-wrap">
              <iframe
                title="Live Invoice Preview"
                className="invoice-preview-iframe"
                srcDoc={buildPrintableHtml(sampleInvoice, draft)}
              />
            </div>
          </aside>
        </div>
      )}

      {tab === "messaging" && (
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>WhatsApp & SMS Integration</h3>
              <p>WhatsApp uses instant pre-filled links. SMS requires configuring Twilio or a Custom SMS Gateway.</p>
            </div>
          </div>
          <div className="form-grid">
            <SelectField
              label="SMS Provider"
              value={draft.smsSettings?.provider || "disabled"}
              allowEmpty={false}
              onChange={(v) => updateSms({ provider: v })}
              options={[
                { value: "disabled", label: "Disabled (No SMS Gateway)" },
                { value: "twilio", label: "Twilio SMS API" },
                { value: "custom_webhook", label: "Custom HTTP SMS Gateway / Webhook" }
              ]}
            />
            <Field
              label="Sender ID / From Number"
              value={draft.smsSettings?.senderId || ""}
              onChange={(v) => updateSms({ senderId: v })}
              placeholder="e.g. +14155551234 or BizManager"
            />
            {draft.smsSettings?.provider === "twilio" && (
              <>
                <Field
                  label="Twilio Account SID"
                  value={draft.smsSettings?.twilioSid || ""}
                  onChange={(v) => updateSms({ twilioSid: v })}
                />
                <Field
                  label="Twilio Auth Token"
                  type="password"
                  value={draft.smsSettings?.twilioToken || ""}
                  onChange={(v) => updateSms({ twilioToken: v })}
                />
              </>
            )}
            {draft.smsSettings?.provider === "custom_webhook" && (
              <>
                <Field
                  label="Gateway Webhook URL"
                  value={draft.smsSettings?.webhookUrl || ""}
                  onChange={(v) => updateSms({ webhookUrl: v })}
                  placeholder="https://sms-provider.example.com/send"
                />
                <Field
                  label="API Key / Bearer Token"
                  type="password"
                  value={draft.smsSettings?.apiKey || ""}
                  onChange={(v) => updateSms({ apiKey: v })}
                />
              </>
            )}
          </div>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              onSaveSettings(draft);
              flash("SMS & messaging settings saved.");
            }}
          >
            Save Messaging Settings
          </button>
        </section>
      )}

      {tab === "profile" && (
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>My Profile & Security</h3>
              <p>Updating your name here updates the Dashboard, Sidebar, Profile, and Activity logs immediately and persists across page refreshes.</p>
            </div>
            <span className="pill">{activeUser?.role}</span>
          </div>
          <div className="form-grid">
            <Field
              label="Display Name *"
              value={profileName}
              onChange={setProfileName}
              placeholder="Enter your name"
            />
            <Field
              label="Email Address"
              value={profileEmail}
              onChange={setProfileEmail}
              placeholder="name@company.com"
            />
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                if (!profileName.trim()) return flash("Display name cannot be empty.");
                onUpdateProfile(activeUser.id, {
                  name: profileName.trim(),
                  email: profileEmail.trim()
                });
                flash("Username & profile saved across Dashboard, Sidebar, and Database.");
              }}
            >
              Save Username & Profile
            </button>
            <button type="button" className="btn light" onClick={onOpenChangePin}>
              Change Admin PIN
            </button>
          </div>
        </section>
      )}

      {tab === "sync" && (
        <section className="form-panel">
          <div className="panel-head">
            <div>
              <h3>Offline Storage, Cloud Sync & Backup</h3>
              <p>All changes save immediately to IndexedDB and queue for Neon PostgreSQL synchronization.</p>
            </div>
            <span className={`status ${syncStatus.isOnline ? "good" : "wait"}`}>
              {syncStatus.isOnline ? "Online" : "Offline Mode"}
            </span>
          </div>

          <div className="report-list" style={{ marginBottom: 18 }}>
            <div>
              <span>Network Status</span>
              <b>{syncStatus.isOnline ? "Connected to Internet" : "Working Offline (Local IndexedDB active)"}</b>
            </div>
            <div>
              <span>Pending Sync Operations</span>
              <b>{syncStatus.pendingCount} collection(s) waiting</b>
            </div>
            <div>
              <span>Last Successful Sync</span>
              <b>{syncStatus.lastSyncAt ? new Date(syncStatus.lastSyncAt).toLocaleString() : "Not synced yet"}</b>
            </div>
            <div>
              <span>Sync Status / Errors</span>
              <b style={{ color: syncStatus.lastError ? "#c34b47" : "#168553" }}>
                {syncStatus.syncing
                  ? "Syncing now..."
                  : syncStatus.lastError || "Healthy (No errors)"}
              </b>
            </div>
          </div>

          <div className="actions">
            <button
              type="button"
              className="btn primary"
              onClick={onManualSync}
              disabled={!syncStatus.isOnline || syncStatus.syncing}
            >
              {syncStatus.syncing ? "Syncing..." : "Sync Now to Neon PostgreSQL"}
            </button>
            <button type="button" className="btn light" onClick={onExportBackup}>
              Download Complete JSON Backup
            </button>
            <label className="btn outline" style={{ display: "inline-flex", alignItems: "center" }}>
              Restore JSON Backup
              <input
                type="file"
                accept="application/json"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </section>
      )}
    </div>
  );
}
