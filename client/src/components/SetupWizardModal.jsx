import { useState } from "react";
import { BUSINESS_TYPES } from "../config/businessTemplates";
import { Field, Modal, SelectField } from "./UI";

export function SetupWizardModal({ open, settings, onComplete, onClose }) {
  const [businessType, setBusinessType] = useState(settings?.businessType || "Oil Change Business");
  const [businessName, setBusinessName] = useState(
    settings?.businessName && settings.businessName !== "BizManager Store"
      ? settings.businessName
      : ""
  );
  const [phone, setPhone] = useState(settings?.phone || "");
  const [address, setAddress] = useState(settings?.address || "");

  const handleFinish = (e) => {
    e.preventDefault();
    const preset = BUSINESS_TYPES[businessType] || BUSINESS_TYPES["Other Business"];
    onComplete({
      ...settings,
      setupCompleted: true,
      businessType,
      businessName: businessName.trim() || `${businessType} Workspace`,
      phone: phone.trim(),
      address: address.trim(),
      enabledModules: { ...preset.enabledModules },
      optionalFields: { ...preset.optionalFields }
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Welcome to BizManager Setup"
      subtitle="Select your business type to automatically configure relevant modules, inventory fields, and invoice options. You can customize every toggle anytime in Settings."
    >
      <form onSubmit={handleFinish}>
        <div className="business-type-grid">
          {Object.values(BUSINESS_TYPES).map((bt) => (
            <button
              type="button"
              key={bt.label}
              className={`business-type-card ${businessType === bt.label ? "selected" : ""}`}
              onClick={() => setBusinessType(bt.label)}
            >
              <b>{bt.label}</b>
              <small>{bt.subtitle}</small>
            </button>
          ))}
        </div>

        <div className="form-grid" style={{ marginTop: 16 }}>
          <Field
            label="Business / Shop Name *"
            value={businessName}
            onChange={setBusinessName}
            placeholder="e.g. Al-Noor Traders / Auto Care"
          />
          <Field
            label="Business Phone"
            value={phone}
            onChange={setPhone}
            placeholder="0300-0000000"
          />
          <Field
            label="Address"
            value={address}
            onChange={setAddress}
            placeholder="City / Market"
          />
          <SelectField
            label="Selected Preset"
            value={businessType}
            allowEmpty={false}
            onChange={setBusinessType}
            options={Object.keys(BUSINESS_TYPES)}
          />
        </div>

        <div className="actions" style={{ justifyContent: "flex-end", marginTop: 14 }}>
          <button type="button" className="btn outline" onClick={onClose}>
            Skip for Now
          </button>
          <button type="submit" className="btn primary">
            Apply & Launch BizManager
          </button>
        </div>
      </form>
    </Modal>
  );
}
