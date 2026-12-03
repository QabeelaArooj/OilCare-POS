export const BUSINESS_TYPES = {
  "Oil Change Business": {
    label: "Oil Change Business",
    subtitle: "Workshop, lubes, filters & vehicle maintenance",
    categories: ["Engine Oil", "Oil Filter", "Air Filter", "Gear Oil", "Coolant", "Service", "Other"],
    services: ["Oil Change", "Oil + Filter Change", "Full Service", "Transmission Oil", "Product Sale Only"],
    units: ["Litre", "Bottle", "Can", "Piece", "Service"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: true,
      nextOilChange: true,
      mfgDate: false,
      expiryDate: false,
      batchNumber: false,
      barcode: false,
      vehicleManagement: true,
      productWarranty: false,
      serialNumber: false,
      extraProductFields: false,
      extraCustomerFields: false,
      extraInvoiceFields: false
    }
  },
  "General Store": {
    label: "General Store",
    subtitle: "Groceries, FMCG & daily retail items",
    categories: ["Groceries", "Beverages", "Snacks", "Dairy", "Household", "Personal Care", "Other"],
    services: ["Retail Sale", "Bulk Sale", "Home Delivery"],
    units: ["Piece", "Pack", "Kg", "Gram", "Litre", "Dozen", "Box"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: true,
      expiryDate: true,
      batchNumber: false,
      barcode: true,
      vehicleManagement: false,
      productWarranty: false,
      serialNumber: false,
      extraProductFields: false,
      extraCustomerFields: false,
      extraInvoiceFields: false
    }
  },
  "Medical Store": {
    label: "Medical Store",
    subtitle: "Pharmacy, medicines, batch & expiry tracking",
    categories: ["Tablets", "Syrups", "Injections", "Capsules", "Surgical", "OTC", "Other"],
    services: ["Pharmacy Sale", "Prescription Bill", "Wholesale Supply"],
    units: ["Strip", "Box", "Bottle", "Vial", "Tube", "Piece"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: true,
      expiryDate: true,
      batchNumber: true,
      barcode: true,
      vehicleManagement: false,
      productWarranty: false,
      serialNumber: false,
      extraProductFields: true,
      extraCustomerFields: false,
      extraInvoiceFields: false
    }
  },
  "Hardware Store": {
    label: "Hardware Store",
    subtitle: "Tools, building materials, plumbing & paints",
    categories: ["Tools", "Plumbing", "Electrical", "Paint", "Fasteners", "Cement & Steel", "Other"],
    services: ["Counter Sale", "Contractor Order", "Delivery"],
    units: ["Piece", "Kg", "Feet", "Meter", "Box", "Bucket", "Bag"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: false,
      expiryDate: false,
      batchNumber: false,
      barcode: true,
      vehicleManagement: false,
      productWarranty: true,
      serialNumber: false,
      extraProductFields: true,
      extraCustomerFields: false,
      extraInvoiceFields: false
    }
  },
  "Electronics Store": {
    label: "Electronics Store",
    subtitle: "Appliances, mobiles, serials & warranty tracking",
    categories: ["Mobile & Accessories", "Appliances", "Computers", "Cables", "Audio", "Solar / Batteries", "Other"],
    services: ["Product Sale", "Installation", "Repair Service"],
    units: ["Piece", "Set", "Box", "Unit"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: false,
      expiryDate: false,
      batchNumber: false,
      barcode: true,
      vehicleManagement: false,
      productWarranty: true,
      serialNumber: true,
      extraProductFields: true,
      extraCustomerFields: false,
      extraInvoiceFields: true
    }
  },
  "LPG Business": {
    label: "LPG Business",
    subtitle: "Gas cylinders, refilling, commercial & domestic supply",
    categories: ["Domestic Cylinder", "Commercial Cylinder", "Gas Refill (Kg)", "Regulators & Pipes", "Stoves", "Other"],
    services: ["Cylinder Refill", "New Connection", "Commercial Delivery", "Gas Sale"],
    units: ["Kg", "Cylinder", "Piece"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: false,
      expiryDate: false,
      batchNumber: false,
      barcode: false,
      vehicleManagement: false,
      productWarranty: false,
      serialNumber: true,
      extraProductFields: true,
      extraCustomerFields: true,
      extraInvoiceFields: true
    }
  },
  "Wholesale Business": {
    label: "Wholesale Business",
    subtitle: "Bulk distribution, dealer billing & credit accounts",
    categories: ["Bulk Goods", "Cartons", "Raw Material", "Finished Goods", "Other"],
    services: ["Wholesale Invoice", "Dealer Dispatch", "Cash & Carry"],
    units: ["Carton", "Box", "Bag", "Kg", "Piece", "Dozen"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: true,
      expiryDate: true,
      batchNumber: true,
      barcode: true,
      vehicleManagement: false,
      productWarranty: false,
      serialNumber: false,
      extraProductFields: true,
      extraCustomerFields: true,
      extraInvoiceFields: true
    }
  },
  "Retail Business": {
    label: "Retail Business",
    subtitle: "Shop POS, barcode billing & customer management",
    categories: ["General", "Apparel", "Cosmetics", "Accessories", "Home Goods", "Other"],
    services: ["Counter Sale", "Gift Wrap", "Delivery"],
    units: ["Piece", "Pair", "Set", "Box", "Pack"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: false,
      expiryDate: false,
      batchNumber: false,
      barcode: true,
      vehicleManagement: false,
      productWarranty: false,
      serialNumber: false,
      extraProductFields: false,
      extraCustomerFields: false,
      extraInvoiceFields: false
    }
  },
  "Other Business": {
    label: "Other Business",
    subtitle: "Custom business setup — toggle any fields you need",
    categories: ["General", "Services", "Products", "Other"],
    services: ["Standard Sale", "Service Charge", "Custom Order"],
    units: ["Piece", "Unit", "Kg", "Litre", "Hour", "Service"],
    enabledModules: {
      sales: true,
      purchases: true,
      inventory: true,
      customers: true,
      suppliers: true,
      accounts: true,
      expenses: true,
      otherIncome: true,
      loans: true,
      reports: true
    },
    optionalFields: {
      meterReading: false,
      nextOilChange: false,
      mfgDate: false,
      expiryDate: false,
      batchNumber: false,
      barcode: false,
      vehicleManagement: false,
      productWarranty: false,
      serialNumber: false,
      extraProductFields: false,
      extraCustomerFields: false,
      extraInvoiceFields: false
    }
  }
};

export const OPTIONAL_FIELD_META = [
  { key: "meterReading", label: "Meter Reading", desc: "Capture odometer / meter reading in vehicles & sales invoices" },
  { key: "nextOilChange", label: "Next Oil Change", desc: "Track and print next oil change mileage / service reminder" },
  { key: "vehicleManagement", label: "Vehicle Management", desc: "Attach vehicles (make, model, type, registration) to customers" },
  { key: "mfgDate", label: "Manufacturing Date", desc: "Show manufacturing date field on products & inventory" },
  { key: "expiryDate", label: "Expiry Date", desc: "Show expiry date & expired/expiring alerts for medicines & goods" },
  { key: "batchNumber", label: "Batch Number", desc: "Track batch / lot numbers in inventory & purchases" },
  { key: "barcode", label: "Barcode", desc: "Enable product barcode field & barcode search in billing" },
  { key: "productWarranty", label: "Product Warranty", desc: "Include warranty period on products and invoices" },
  { key: "serialNumber", label: "Serial Number", desc: "Track serial / IMEI / cylinder numbers" },
  { key: "extraProductFields", label: "Additional Product Fields", desc: "Show custom notes / specification field on products" },
  { key: "extraCustomerFields", label: "Additional Customer Fields", desc: "Show extra customer notes / credit terms" },
  { key: "extraInvoiceFields", label: "Additional Invoice Fields", desc: "Show invoice notes / extra reference field" }
];

export const MODULE_META = [
  { key: "sales", label: "Sales / Billing" },
  { key: "purchases", label: "Purchases" },
  { key: "inventory", label: "Stock / Inventory" },
  { key: "customers", label: "Customers & Vehicles" },
  { key: "suppliers", label: "Suppliers" },
  { key: "accounts", label: "Accounts & Receivables" },
  { key: "expenses", label: "Expenses" },
  { key: "otherIncome", label: "Other Income" },
  { key: "loans", label: "Loan Management" },
  { key: "reports", label: "Cash Flow & Reports" }
];

export const USER_ROLES = [
  "Admin / Manager",
  "User 1",
  "User 2",
  "User 3",
  "User 4"
];

export const PERMISSION_KEYS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "sales", label: "Create Sales" },
  { key: "purchases", label: "Record Purchases" },
  { key: "inventory", label: "Manage Inventory" },
  { key: "customers", label: "Customers & Vehicles" },
  { key: "suppliers", label: "Suppliers" },
  { key: "accounts", label: "Customer Payments" },
  { key: "expenses", label: "Expenses" },
  { key: "otherIncome", label: "Other Income" },
  { key: "loans", label: "Loans & Installments" },
  { key: "reports", label: "Financial Reports" },
  { key: "approveInvoices", label: "Approve / Reject Entries" },
  { key: "deleteRecords", label: "Delete Records" },
  { key: "users", label: "Manage Users" },
  { key: "settings", label: "Business & Print Settings" }
];

export const fullPermissions = () =>
  PERMISSION_KEYS.reduce((acc, p) => ({ ...acc, [p.key]: true }), {});

export const standardUserPermissions = () => ({
  dashboard: true,
  sales: true,
  purchases: true,
  inventory: true,
  customers: true,
  suppliers: true,
  accounts: true,
  expenses: true,
  otherIncome: true,
  loans: false,
  reports: false,
  approveInvoices: false,
  deleteRecords: false,
  users: false,
  settings: false
});

export const DEFAULT_PRINT_SETTINGS = {
  printerType: "Thermal Printer", // "Regular Printer" | "Thermal Printer"
  paperSize: "3 inch", // "2 inch" | "3 inch" | "4 inch" | "Custom"
  customWidthMm: 80,
  customHeightMm: 297,
  defaultPrinterName: "",
  escposHost: "",
  escposPort: 9100,
  invoiceLayout: "Standard", // "Standard" | "Detailed" | "Compact"
  invoiceTheme: "Modern", // "Modern" | "Classic" | "Minimal" | "Thermal Bold"
  textPrinting: true,
  boldText: true,
  autoCutPaper: false,
  openCashDrawer: false,
  extraLinesAtEnd: 3,
  numberOfCopies: 1,
  fontSizePx: 12,
  marginMm: 4,
  showLogo: true,
  footerNote: "Thank you for your business!"
};

export const DEFAULT_SMS_SETTINGS = {
  provider: "disabled", // "disabled" | "twilio" | "custom_webhook"
  senderId: "",
  twilioSid: "",
  twilioToken: "",
  webhookUrl: "",
  apiKey: ""
};

export const DEFAULT_BUSINESS_SETTINGS = {
  id: "business-settings-main",
  client_id: "business-settings-main",
  setupCompleted: false,
  businessType: "Oil Change Business",
  businessName: "BizManager Store",
  email: "info@bizmanager.local",
  phone: "",
  address: "",
  currency: "PKR (Rs.)",
  logoData: "",
  enabledModules: { ...BUSINESS_TYPES["Oil Change Business"].enabledModules },
  optionalFields: { ...BUSINESS_TYPES["Oil Change Business"].optionalFields },
  printSettings: { ...DEFAULT_PRINT_SETTINGS },
  smsSettings: { ...DEFAULT_SMS_SETTINGS }
};
