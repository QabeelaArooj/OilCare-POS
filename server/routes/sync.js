const express = require("express");
const router = express.Router();
const pool = require("../db");
const { requireActiveUser } = require("../middleware/auth");

// =====================================
// HELPERS
// =====================================

const getClientId = (item) =>
  String(item?.client_id || item?.id || "").trim();

const validAmount = (value, label, allowZero = true) => {
  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    (allowZero ? amount < 0 : amount <= 0)
  ) {
    throw new Error(`Invalid ${label}`);
  }

  return amount;
};

const getPaymentStatus = (paid, total) => {
  if (paid <= 0) return "Unpaid";
  if (paid >= total) return "Paid";
  return "Partially Paid";
};

const nullIfEmpty = (val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s ? s : null;
};

const parseIsoTimestampOrNull = (val) => {
  if (!val) return null;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

const USER_SELECT_SQL = `SELECT id, client_id, name, email, role,
  CASE WHEN is_active = false OR LOWER(COALESCE(status, 'Active')) = 'inactive' THEN 'Inactive' ELSE 'Active' END AS status,
  (CASE WHEN is_active = false OR LOWER(COALESCE(status, 'Active')) = 'inactive' THEN false ELSE true END) AS is_active,
  pin, permissions,
  to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at
  FROM users ORDER BY id ASC`;

// =====================================
// 0. BOOTSTRAP FETCH (RESTORE / HYDRATE)
// =====================================

router.get("/bootstrap", async (req, res) => {
  try {
    const [
      customers,
      products,
      suppliers,
      expenses,
      vehicles,
      purchases,
      purchaseItems,
      invoices,
      invoiceItems,
      payments,
      supplierPayments,
      users,
      otherIncome,
      loans,
      loanInstallments,
      notifications,
      settings
    ] = await Promise.all([
      pool.query("SELECT * FROM customers ORDER BY id DESC"),
      pool.query("SELECT * FROM products ORDER BY id DESC"),
      pool.query("SELECT * FROM suppliers ORDER BY id DESC"),
      pool.query("SELECT * FROM expenses ORDER BY id DESC"),
      pool.query("SELECT * FROM vehicles ORDER BY id DESC"),
      pool.query("SELECT * FROM purchases ORDER BY id DESC"),
      pool.query("SELECT * FROM purchase_items ORDER BY id ASC"),
      pool.query("SELECT * FROM invoices ORDER BY id DESC"),
      pool.query("SELECT * FROM invoice_items ORDER BY id ASC"),
      pool.query("SELECT * FROM payments ORDER BY id DESC"),
      pool.query("SELECT * FROM supplier_payments ORDER BY id DESC"),
      pool.query("SELECT id, client_id, name, username, email, role, status, is_active, permissions FROM users ORDER BY id ASC"),
      pool.query("SELECT * FROM other_income ORDER BY income_date DESC, id DESC"),
      pool.query("SELECT * FROM loans ORDER BY received_date DESC, id DESC"),
      pool.query("SELECT * FROM loan_installments ORDER BY installment_number ASC, id ASC"),
      pool.query("SELECT * FROM activity_notifications ORDER BY created_at DESC LIMIT 300"),
      pool.query("SELECT * FROM business_settings ORDER BY id ASC LIMIT 1")
    ]);

    res.json({
      success: true,
      data: {
        customers: customers.rows,
        products: products.rows,
        suppliers: suppliers.rows,
        expenses: expenses.rows,
        vehicles: vehicles.rows,
        purchases: purchases.rows,
        purchaseItems: purchaseItems.rows,
        invoices: invoices.rows,
        invoiceItems: invoiceItems.rows,
        payments: payments.rows,
        supplierPayments: supplierPayments.rows,
        users: users.rows,
        otherIncome: otherIncome.rows,
        loans: loans.rows,
        loanInstallments: loanInstallments.rows,
        notifications: notifications.rows,
        settings: settings.rows[0] || null
      }
    });
  } catch (error) {
    console.error("Bootstrap fetch error:", error.message);
    res.status(500).json({ success: false, message: "Bootstrap failed", error: error.message });
  }
});

// =====================================
// 1. SYNC CUSTOMERS
// =====================================

router.post("/customers", async (req, res) => {
  let client;

  try {
    const customers = req.body.customers;

    if (!Array.isArray(customers)) {
      return res.status(400).json({
        success: false,
        message: "Customers must be an array"
      });
    }

    client = await pool.connect();
    await client.query("BEGIN");

    let count = 0;

    for (const customer of customers) {
      if (!customer.name?.trim()) continue;

      const clientId = getClientId(customer);

      if (!clientId) {
        throw new Error("Customer ID is missing");
      }

      await client.query(
        `INSERT INTO customers
          (client_id, name, phone, email, address, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
         ON CONFLICT (client_id)
         DO UPDATE SET
           name = EXCLUDED.name,
           phone = EXCLUDED.phone,
           email = EXCLUDED.email,
           address = EXCLUDED.address,
           notes = EXCLUDED.notes,
           updated_at = CURRENT_TIMESTAMP`,
        [
          clientId,
          customer.name.trim(),
          nullIfEmpty(customer.phone),
          nullIfEmpty(customer.email),
          nullIfEmpty(customer.address),
          nullIfEmpty(customer.notes)
        ]
      );

      count++;
    }

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Customers synced successfully",
      count
    });
  } catch (error) {
    if (client) await client.query("ROLLBACK");

    console.error("Customer sync error:", error.message);

    res.status(500).json({
      success: false,
      message: "Customer sync failed",
      error: error.message
    });
  } finally {
    if (client) client.release();
  }
});

// =====================================
// 2. CENTRAL SYNC
// =====================================

router.post("/all", requireActiveUser, async (req, res) => {
  let client;

  try {
    const {
      customers = [],
      products = [],
      suppliers = [],
      expenses = [],
      vehicles = [],
      purchases = [],
      invoices = [],
      payments = [],
      supplierPayments = [],
      users = [],
      otherIncome = [],
      loans = [],
      loanInstallments = [],
      notifications = [],
      settings = null
    } = req.body;

    const collections = {
      customers,
      products,
      suppliers,
      expenses,
      vehicles,
      purchases,
      invoices,
      payments,
      supplierPayments,
      users,
      otherIncome,
      loans,
      loanInstallments,
      notifications
    };

    for (const [name, records] of Object.entries(collections)) {
      if (!Array.isArray(records)) {
        return res.status(400).json({
          success: false,
          message: `${name} must be an array`
        });
      }
    }

    client = await pool.connect();
    await client.query("BEGIN");

    const counts = {
      customers: 0,
      products: 0,
      suppliers: 0,
      expenses: 0,
      vehicles: 0,
      purchases: 0,
      invoices: 0,
      invoice_items: 0,
      payments: 0,
      supplier_payments: 0,
      users: 0,
      other_income: 0,
      loans: 0,
      loan_installments: 0,
      notifications: 0,
      settings: 0
    };

    const syncedCustomerIds = new Map();
    const syncedInvoiceIds = new Map();
    const syncedPurchaseIds = new Map();
    const syncedLoanIds = new Map();

    // =====================================
    // SETTINGS
    // =====================================

    if (settings && typeof settings === "object") {
      const settingsId = String(settings.client_id || settings.id || "business-settings-main");
      await client.query(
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
          updated_at = CURRENT_TIMESTAMP`,
        [
          settingsId,
          settings.businessType || "Oil Change Business",
          settings.businessName || "BizManager Store",
          nullIfEmpty(settings.email),
          nullIfEmpty(settings.phone),
          nullIfEmpty(settings.address),
          settings.currency || "PKR (Rs.)",
          settings.logoData || null,
          JSON.stringify(settings.enabledModules || {}),
          JSON.stringify(settings.optionalFields || {}),
          JSON.stringify(settings.printSettings || {}),
          JSON.stringify(settings.smsSettings || {}),
          Boolean(settings.setupCompleted)
        ]
      );
      counts.settings = 1;
    }

    // =====================================
    // USERS
    // =====================================

    for (const item of users) {
      if (!item.name?.trim()) continue;
      const clientId = getClientId(item);
      if (!clientId) continue;

      const emailVal = nullIfEmpty(item.email);
      const usernameVal = nullIfEmpty(item.username);
      const statusVal = item.status === "Inactive" ? "Inactive" : "Active";
      await client.query(
        `INSERT INTO users
          (client_id, name, username, email, role, status, is_active, pin, permissions, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           name = EXCLUDED.name,
           username = EXCLUDED.username,
           email = EXCLUDED.email,
           role = EXCLUDED.role,
           status = EXCLUDED.status,
           is_active = EXCLUDED.is_active,
           pin = EXCLUDED.pin,
           permissions = EXCLUDED.permissions,
           updated_at = CURRENT_TIMESTAMP`,
        [
          clientId,
          item.name.trim(),
          usernameVal,
          emailVal,
          item.role || "User 1",
          statusVal,
          statusVal === "Active",
          nullIfEmpty(item.pin),
          JSON.stringify(item.permissions || {})
        ]
      ).catch(async (err) => {
        // Fallback if unique email constraint collides across old seeded user
        if (err.code === "23505" && emailVal) {
          await client.query(
            `UPDATE users SET client_id = $1, name = $2, username = $3, role = $4, status = $5,
              is_active = $6, pin = $7, permissions = $8::jsonb, updated_at = CURRENT_TIMESTAMP
             WHERE email = $9`,
            [
              clientId,
              item.name.trim(),
              usernameVal,
              item.role || "User 1",
              statusVal,
              statusVal === "Active",
              nullIfEmpty(item.pin),
              JSON.stringify(item.permissions || {}),
              emailVal
            ]
          );
        } else {
          throw err;
        }
      });

      counts.users++;
    }

    // =====================================
    // CUSTOMERS
    // =====================================

    for (const item of customers) {
      if (!item.name?.trim()) continue;

      const id = getClientId(item);
      if (!id) throw new Error("Customer ID missing");

      const resCust = await client.query(
        `INSERT INTO customers
          (client_id, name, phone, email, address, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
         ON CONFLICT (client_id)
         DO UPDATE SET
           name = EXCLUDED.name,
           phone = EXCLUDED.phone,
           email = EXCLUDED.email,
           address = EXCLUDED.address,
           notes = EXCLUDED.notes,
           updated_at = CURRENT_TIMESTAMP
         RETURNING id`,
        [
          id,
          item.name.trim(),
          nullIfEmpty(item.phone),
          nullIfEmpty(item.email),
          nullIfEmpty(item.address),
          nullIfEmpty(item.notes)
        ]
      );

      syncedCustomerIds.set(id, resCust.rows[0].id);
      counts.customers++;
    }

    // =====================================
    // PRODUCTS
    // =====================================

    for (const item of products) {
      if (!item.name?.trim()) continue;

      const id = getClientId(item);
      if (!id) throw new Error("Product ID missing");

      await client.query(
        `INSERT INTO products
          (client_id, name, brand, category, sku,
           purchase_price, sale_price, stock_quantity, minimum_stock,
           barcode, batch_number, mfg_date, expiry_date, warranty, serial_number, unit, extra_fields, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::date, $13::date, $14, $15, $16, $17::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           name = EXCLUDED.name,
           brand = EXCLUDED.brand,
           category = EXCLUDED.category,
           sku = EXCLUDED.sku,
           purchase_price = EXCLUDED.purchase_price,
           sale_price = EXCLUDED.sale_price,
           stock_quantity = EXCLUDED.stock_quantity,
           minimum_stock = EXCLUDED.minimum_stock,
           barcode = EXCLUDED.barcode,
           batch_number = EXCLUDED.batch_number,
           mfg_date = EXCLUDED.mfg_date,
           expiry_date = EXCLUDED.expiry_date,
           warranty = EXCLUDED.warranty,
           serial_number = EXCLUDED.serial_number,
           unit = EXCLUDED.unit,
           extra_fields = EXCLUDED.extra_fields,
           updated_at = CURRENT_TIMESTAMP`,
        [
          id,
          item.name.trim(),
          nullIfEmpty(item.brand),
          nullIfEmpty(item.category),
          nullIfEmpty(item.sku),
          validAmount(item.buy || 0, "product purchase price"),
          validAmount(item.sale || 0, "product sale price"),
          Math.round(validAmount(item.qty || 0, "product stock")),
          Math.round(validAmount(item.min || 0, "minimum stock")),
          nullIfEmpty(item.barcode),
          nullIfEmpty(item.batchNumber || item.batch_number),
          nullIfEmpty(item.mfgDate || item.mfg_date),
          nullIfEmpty(item.expiryDate || item.expiry_date),
          nullIfEmpty(item.warranty),
          nullIfEmpty(item.serialNumber || item.serial_number),
          nullIfEmpty(item.unit),
          JSON.stringify(item.extraFields || item.extra_fields || {})
        ]
      );

      counts.products++;
    }

    // =====================================
    // SUPPLIERS
    // =====================================

    for (const item of suppliers) {
      if (!item.name?.trim()) continue;

      const id = getClientId(item);
      if (!id) throw new Error("Supplier ID missing");

      await client.query(
        `INSERT INTO suppliers
          (client_id, name, company_name, phone, address)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           name = EXCLUDED.name,
           company_name = EXCLUDED.company_name,
           phone = EXCLUDED.phone,
           address = EXCLUDED.address`,
        [
          id,
          item.name.trim(),
          nullIfEmpty(item.company),
          nullIfEmpty(item.phone),
          nullIfEmpty(item.address)
        ]
      );

      counts.suppliers++;
    }

    // =====================================
    // EXPENSES
    // =====================================

    for (const item of expenses) {
      if (!item.title?.trim()) continue;

      const id = getClientId(item);
      if (!id) throw new Error("Expense ID missing");

      const amount = validAmount(item.amount, "expense amount");

      await client.query(
        `INSERT INTO expenses
          (client_id, title, category, amount, expense_date,
           description, payment_method, created_by_id, created_by_name)
         VALUES ($1, $2, $3, $4,
                 COALESCE($5::date, CURRENT_DATE), $6, $7, $8, $9)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           title = EXCLUDED.title,
           category = EXCLUDED.category,
           amount = EXCLUDED.amount,
           expense_date = EXCLUDED.expense_date,
           description = EXCLUDED.description,
           payment_method = EXCLUDED.payment_method`,
        [
          id,
          item.title.trim(),
          nullIfEmpty(item.category),
          amount,
          nullIfEmpty(item.date),
          nullIfEmpty(item.note),
          item.method || item.payment_method || "Cash",
          item.createdById ? String(item.createdById) : null,
          nullIfEmpty(item.createdByName)
        ]
      );

      counts.expenses++;
    }

    // =====================================
    // VEHICLES
    // =====================================

    for (const item of vehicles) {
      const reg = String(item.reg || item.registration_number || "").trim();
      const owner = String(item.owner || item.owner_name || "").trim();
      if (!reg) continue;

      const id = getClientId(item);
      if (!id) throw new Error("Vehicle ID missing");

      const mileage = Math.max(0, Math.round(Number(item.mileage ?? item.current_mileage ?? 0) || 0));
      const nextOilChange = Math.max(0, Math.round(Number(item.next ?? item.next_oil_change_at ?? 0) || 0));

      const make = nullIfEmpty(item.make || item.company);
      const model = nullIfEmpty(item.model);
      const vType = nullIfEmpty(item.type || item.vehicle_type);
      const customerClientId = nullIfEmpty(item.customerId || item.customer_client_id);
      const dbCustomerId = customerClientId ? syncedCustomerIds.get(customerClientId) || null : null;

      await client.query(
        `INSERT INTO vehicles
          (client_id, customer_id, customer_client_id, vehicle_name,
           make, model, vehicle_type, registration_number,
           owner_name, current_mileage, next_oil_change_at, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           customer_id = COALESCE(EXCLUDED.customer_id, vehicles.customer_id),
           customer_client_id = COALESCE(EXCLUDED.customer_client_id, vehicles.customer_client_id),
           vehicle_name = EXCLUDED.vehicle_name,
           make = EXCLUDED.make,
           model = EXCLUDED.model,
           vehicle_type = EXCLUDED.vehicle_type,
           registration_number = EXCLUDED.registration_number,
           owner_name = EXCLUDED.owner_name,
           current_mileage = EXCLUDED.current_mileage,
           next_oil_change_at = EXCLUDED.next_oil_change_at,
           notes = EXCLUDED.notes,
           updated_at = CURRENT_TIMESTAMP`,
        [
          id,
          dbCustomerId,
          customerClientId,
          [make, model].filter(Boolean).join(" ") || reg || "Vehicle",
          make,
          model,
          vType,
          reg,
          owner || "Customer",
          mileage,
          nextOilChange,
          nullIfEmpty(item.notes)
        ]
      );

      counts.vehicles++;
    }

    // =====================================
    // PURCHASES + PURCHASE ITEMS
    // =====================================

    for (const item of purchases) {
      const isHistorical = Boolean(item.isHistorical || item.is_historical);
      const productLabel = String(item.product || item.description || (isHistorical ? "Previous Supplier Bill" : "")).trim();
      if (!productLabel) {
        continue;
      }

      const purchaseId = getClientId(item);
      if (!purchaseId) continue;

      const quantity = Math.max(1, Number(item.qty || 1));
      const total = item.total_amount !== undefined && Number.isFinite(Number(item.total_amount))
        ? Number(item.total_amount)
        : quantity * Number(item.cost || 0);
      const cost = Number(item.cost ?? (total / quantity)) || 0;

      if (!Number.isFinite(total) || total < 0) {
        continue;
      }

      const productClientId = String(item.product_client_id || "").trim();

      let productResult = { rows: [] };
      if (!isHistorical) {
        if (productClientId) {
          productResult = await client.query(
            `SELECT id FROM products WHERE client_id = $1 LIMIT 2`,
            [productClientId]
          );
        } else {
          productResult = await client.query(
            `SELECT id FROM products WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) LIMIT 2`,
            [productLabel]
          );
        }
        if (productResult.rows.length !== 1) continue;
      } else if (productClientId) {
        productResult = await client.query(
          `SELECT id FROM products WHERE client_id = $1 LIMIT 1`,
          [productClientId]
        );
      }
      const productId = productResult.rows[0]?.id || null;

      let supplierId = null;
      if (typeof item.supplier === "string" && item.supplier.trim() && item.supplier.trim() !== "-") {
        const supplierResult = await client.query(
          `SELECT id FROM suppliers WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) LIMIT 2`,
          [item.supplier.trim()]
        );
        if (supplierResult.rows.length === 1) {
          supplierId = supplierResult.rows[0].id;
        }
      }

      const hasPaymentData =
        item.paid !== undefined ||
        item.paid_amount !== undefined ||
        item.initial_paid !== undefined ||
        item.initial_paid_amount !== undefined;

      const initialValue =
        item.initial_paid_amount ??
        item.initial_paid ??
        item.paid ??
        item.paid_amount;

      const initialPaid = hasPaymentData ? Number(initialValue ?? 0) : null;
      const paidAmount = hasPaymentData ? Number(item.paid ?? item.paid_amount ?? initialPaid ?? 0) : null;

      if (
        hasPaymentData &&
        (!Number.isFinite(initialPaid) || !Number.isFinite(paidAmount) || initialPaid < 0 || paidAmount < initialPaid || paidAmount > total)
      ) {
        throw new Error(`Invalid purchase payment: ${purchaseId}`);
      }

      const paymentMethod = item.payment_method || "Cash";
      const paymentStatus = paidAmount === null ? null : getPaymentStatus(paidAmount, total);

      const purchaseResult = await client.query(
        `INSERT INTO purchases
          (client_id, supplier_id, invoice_number,
           purchase_date, total_amount, paid_amount,
           initial_paid_amount, payment_method, payment_status,
           created_by_id, created_by_name, notes,
           is_historical, product_name, quantity, unit_cost, purchase_type)
         VALUES (
           $1, $2, $3,
           COALESCE($4::date, CURRENT_DATE),
           $5,
           COALESCE($6, 0),
           COALESCE($7, 0),
           $8,
           COALESCE($9, 'Unpaid'),
           $10, $11, $12,
           $13, $14, $15, $16, $17
         )
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           supplier_id = EXCLUDED.supplier_id,
           invoice_number = EXCLUDED.invoice_number,
           purchase_date = EXCLUDED.purchase_date,
           total_amount = EXCLUDED.total_amount,
           paid_amount = CASE
             WHEN $6::numeric IS NULL THEN purchases.paid_amount
             ELSE EXCLUDED.paid_amount
           END,
           initial_paid_amount = CASE
             WHEN $7::numeric IS NULL THEN purchases.initial_paid_amount
             ELSE EXCLUDED.initial_paid_amount
           END,
           payment_method = COALESCE($8, purchases.payment_method),
           payment_status = CASE
             WHEN $9::text IS NULL THEN purchases.payment_status
             ELSE EXCLUDED.payment_status
           END,
           notes = EXCLUDED.notes,
           is_historical = EXCLUDED.is_historical,
           product_name = EXCLUDED.product_name,
           quantity = EXCLUDED.quantity,
           unit_cost = EXCLUDED.unit_cost,
           purchase_type = EXCLUDED.purchase_type
         RETURNING id`,
        [
          purchaseId,
          supplierId,
          item.reference && item.reference !== "-" ? item.reference : null,
          nullIfEmpty(item.date),
          total,
          paidAmount,
          initialPaid,
          paymentMethod,
          paymentStatus,
          item.createdById ? String(item.createdById) : null,
          nullIfEmpty(item.createdByName),
          nullIfEmpty(item.notes),
          isHistorical,
          productLabel,
          quantity,
          cost,
          item.purchaseType || item.purchase_type || (paidAmount === 0 ? "Credit" : paidAmount < total ? "Partial" : "Cash")
        ]
      );

      const dbPurchaseId = purchaseResult.rows[0].id;
      syncedPurchaseIds.set(purchaseId, dbPurchaseId);

      if (productId) {
        const purchaseItemClientId = `${purchaseId}:item`;
        await client.query(
          `INSERT INTO purchase_items
            (client_id, purchase_id, product_id, quantity, unit_price, total_price)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (client_id) WHERE client_id IS NOT NULL
           DO UPDATE SET
             purchase_id = EXCLUDED.purchase_id,
             product_id = EXCLUDED.product_id,
             quantity = EXCLUDED.quantity,
             unit_price = EXCLUDED.unit_price,
             total_price = EXCLUDED.total_price`,
          [purchaseItemClientId, dbPurchaseId, productId, Math.round(quantity), cost, total]
        );
      }

      counts.purchases++;
    }

    // =====================================
    // INVOICES + INVOICE ITEMS
    // =====================================

    for (const item of invoices) {
      const invoiceClientId = getClientId(item);
      if (!invoiceClientId) continue;

      const invoiceNumber = String(item.invoice_number || item.id || "").trim();
      if (!invoiceNumber) {
        throw new Error(`Invoice number missing for ${invoiceClientId}`);
      }

      const customerName = String(item.customer || item.customer_name || "").trim();
      const customerPhone = String(item.phone || "").trim();

      let customerId = item.customerId ? syncedCustomerIds.get(item.customerId) || null : null;

      if (!customerId && customerName) {
        const customerResult = await client.query(
          `SELECT id FROM customers
           WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
             AND COALESCE(phone, '') = $2
           ORDER BY id LIMIT 1`,
          [customerName, customerPhone]
        );

        if (customerResult.rows.length > 0) {
          customerId = customerResult.rows[0].id;
        } else {
          const customerClientId = `invoice-customer:${invoiceClientId}`;
          const newCustomer = await client.query(
            `INSERT INTO customers (client_id, name, phone)
             VALUES ($1, $2, $3)
             ON CONFLICT (client_id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone
             RETURNING id`,
            [customerClientId, customerName, customerPhone || null]
          );
          customerId = newCustomer.rows[0].id;
        }
      }

      const vehicleValue = String(item.vehicle || "").trim();
      let vehicleId = null;

      if (vehicleValue && vehicleValue !== "-") {
        const vehicleResult = await client.query(
          `SELECT id FROM vehicles WHERE registration_number = $1 OR vehicle_name = $1 ORDER BY id LIMIT 1`,
          [vehicleValue]
        );
        if (vehicleResult.rows.length) {
          vehicleId = vehicleResult.rows[0].id;
        }
      }

      const subtotal = validAmount(item.subtotal ?? 0, "invoice subtotal");
      const discount = validAmount(item.discount ?? 0, "invoice discount");
      const tax = validAmount(item.tax ?? 0, "invoice tax");
      const totalAmount = validAmount(item.total ?? item.total_amount ?? 0, "invoice total");
      const paidAmount = validAmount(item.paid ?? item.paid_amount ?? 0, "invoice paid amount");

      if (paidAmount > totalAmount) {
        throw new Error(`Invoice payment exceeds total: ${invoiceClientId}`);
      }

      const paymentStatus = getPaymentStatus(paidAmount, totalAmount);

      const isHistorical = Boolean(item.isHistorical || item.is_historical);
      const saleType = item.saleType || item.sale_type || (paidAmount <= 0 ? "Credit" : paidAmount < totalAmount ? "Partial" : "Cash");

      const invoiceResult = await client.query(
        `INSERT INTO invoices
          (client_id, invoice_number, customer_id, vehicle_id,
           invoice_date, subtotal, discount, tax,
           total_amount, paid_amount, payment_status,
           payment_method, service_type, mileage, next_oil_change,
           vehicle_reg, created_by_id, created_by_name, status, notes, extra_fields,
           is_historical, sale_type)
         VALUES (
           $1, $2, $3, $4,
           COALESCE($5::timestamp, CURRENT_TIMESTAMP),
           $6, $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16, $17, $18, $19, $20, $21::jsonb,
           $22, $23
         )
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           invoice_number = EXCLUDED.invoice_number,
           customer_id = EXCLUDED.customer_id,
           vehicle_id = EXCLUDED.vehicle_id,
           invoice_date = EXCLUDED.invoice_date,
           subtotal = EXCLUDED.subtotal,
           discount = EXCLUDED.discount,
           tax = EXCLUDED.tax,
           total_amount = EXCLUDED.total_amount,
           paid_amount = EXCLUDED.paid_amount,
           payment_status = EXCLUDED.payment_status,
           payment_method = EXCLUDED.payment_method,
           service_type = EXCLUDED.service_type,
           mileage = EXCLUDED.mileage,
           next_oil_change = EXCLUDED.next_oil_change,
           vehicle_reg = EXCLUDED.vehicle_reg,
           status = EXCLUDED.status,
           notes = EXCLUDED.notes,
           extra_fields = EXCLUDED.extra_fields,
           is_historical = EXCLUDED.is_historical,
           sale_type = EXCLUDED.sale_type
         RETURNING id`,
        [
          invoiceClientId,
          invoiceNumber,
          customerId,
          vehicleId,
          nullIfEmpty(item.date),
          subtotal,
          discount,
          tax,
          totalAmount,
          paidAmount,
          paymentStatus,
          item.paymentMethod || item.payment_method || "Cash",
          nullIfEmpty(item.service),
          item.mileage ? Math.round(Number(item.mileage)) : null,
          item.nextOilChange ? Math.round(Number(item.nextOilChange)) : null,
          vehicleValue && vehicleValue !== "-" ? vehicleValue : null,
          item.createdById ? String(item.createdById) : null,
          nullIfEmpty(item.createdByName),
          item.status || "Approved",
          nullIfEmpty(item.notes),
          JSON.stringify(item.extraFields || {}),
          isHistorical,
          saleType
        ]
      );

      const databaseInvoiceId = invoiceResult.rows[0].id;
      syncedInvoiceIds.set(invoiceClientId, databaseInvoiceId);

      let invoiceItems = Array.isArray(item.items) ? item.items : [];
      if (invoiceItems.length === 0 && String(item.service || "").trim()) {
        invoiceItems = [{
          product: item.service,
          qty: 1,
          price: totalAmount,
          total: totalAmount
        }];
      }

      for (let index = 0; index < invoiceItems.length; index++) {
        const line = invoiceItems[index] || {};
        const itemName = String(line.product || line.item_name || line.name || "").trim();
        if (!itemName) continue;

        const quantity = Math.max(1, Math.round(Number(line.qty ?? line.quantity ?? 1)));
        const unitPrice = Number(line.price ?? line.unit_price ?? 0);
        const lineDiscount = Number(line.discount ?? 0);
        const lineTotal = Number(line.total ?? line.total_price ?? Math.max(0, quantity * unitPrice - lineDiscount));

        const productClientId = String(line.product_client_id || "").trim();
        let productResult;
        if (productClientId) {
          productResult = await client.query(
            `SELECT id, purchase_price FROM products WHERE client_id = $1 LIMIT 1`,
            [productClientId]
          );
        } else {
          productResult = await client.query(
            `SELECT id, purchase_price FROM products WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) ORDER BY id LIMIT 1`,
            [itemName]
          );
        }

        const productId = productResult.rows.length ? productResult.rows[0].id : null;
        const unitCost = validAmount(
          line.unit_cost ?? line.cost ?? productResult.rows[0]?.purchase_price ?? 0,
          "invoice item unit cost"
        );

        const itemClientId = `${invoiceClientId}:item:${index}`;
        await client.query(
          `INSERT INTO invoice_items
            (client_id, invoice_id, product_id, item_name,
             quantity, unit_price, discount, total_price, unit_cost)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (client_id) WHERE client_id IS NOT NULL
           DO UPDATE SET
             invoice_id = EXCLUDED.invoice_id,
             product_id = EXCLUDED.product_id,
             item_name = EXCLUDED.item_name,
             quantity = EXCLUDED.quantity,
             unit_price = EXCLUDED.unit_price,
             discount = EXCLUDED.discount,
             total_price = EXCLUDED.total_price,
             unit_cost = EXCLUDED.unit_cost`,
          [itemClientId, databaseInvoiceId, productId, itemName, quantity, unitPrice, lineDiscount, lineTotal, unitCost]
        );

        counts.invoice_items++;
      }

      counts.invoices++;
    }

    // =====================================
    // CUSTOMER PAYMENTS
    // =====================================

    for (const item of payments) {
      const paymentClientId = getClientId(item);
      if (!paymentClientId) continue;

      const localInvoiceId = String(item.invoice || item.invoice_id || "").trim();
      if (!localInvoiceId) continue;

      let databaseInvoiceId = syncedInvoiceIds.get(localInvoiceId);
      if (!databaseInvoiceId) {
        const invoiceLookup = await client.query(
          `SELECT id FROM invoices WHERE client_id = $1 LIMIT 1`,
          [localInvoiceId]
        );
        if (!invoiceLookup.rows.length) continue;
        databaseInvoiceId = invoiceLookup.rows[0].id;
        syncedInvoiceIds.set(localInvoiceId, databaseInvoiceId);
      }

      const amount = validAmount(item.amount, "customer payment", false);

      await client.query(
        `INSERT INTO payments
          (client_id, invoice_id, amount, payment_method,
           payment_date, reference_number, notes)
         VALUES (
           $1, $2, $3, $4,
           COALESCE($5::timestamp, CURRENT_TIMESTAMP),
           $6, $7
         )
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           invoice_id = EXCLUDED.invoice_id,
           amount = EXCLUDED.amount,
           payment_method = EXCLUDED.payment_method,
           payment_date = EXCLUDED.payment_date,
           reference_number = EXCLUDED.reference_number,
           notes = EXCLUDED.notes`,
        [
          paymentClientId,
          databaseInvoiceId,
          amount,
          item.method || item.payment_method || "Cash",
          nullIfEmpty(item.date || item.payment_date),
          nullIfEmpty(item.reference_number),
          nullIfEmpty(item.notes)
        ]
      );

      counts.payments++;
    }

    // =====================================
    // SUPPLIER PAYMENTS
    // =====================================

    for (const item of supplierPayments) {
      const paymentClientId = getClientId(item);
      if (!paymentClientId) continue;

      const localPurchaseId = String(item.purchase || item.purchase_id || "").trim();
      if (!localPurchaseId) continue;

      let databasePurchaseId = syncedPurchaseIds.get(localPurchaseId);
      if (!databasePurchaseId) {
        const lookup = await client.query(
          `SELECT id FROM purchases WHERE client_id = $1 LIMIT 1`,
          [localPurchaseId]
        );
        if (!lookup.rows.length) continue;
        databasePurchaseId = lookup.rows[0].id;
      }

      const amount = validAmount(item.amount, "supplier payment", false);
      const paymentMethod = item.method || item.payment_method || "Cash";

      const purchaseLookup = await client.query(
        `SELECT id, total_amount, initial_paid_amount FROM purchases WHERE id = $1 FOR UPDATE`,
        [databasePurchaseId]
      );
      if (!purchaseLookup.rows.length) continue;

      const purchase = purchaseLookup.rows[0];

      await client.query(
        `INSERT INTO supplier_payments
          (client_id, supplier_id, purchase_id, amount,
           payment_method, payment_date, reference_number, notes)
         VALUES (
           $1,
           (SELECT supplier_id FROM purchases WHERE id = $2),
           $2, $3, $4,
           COALESCE($5::timestamp, CURRENT_TIMESTAMP),
           $6, $7
         )
         ON CONFLICT (client_id)
         DO UPDATE SET
           supplier_id = EXCLUDED.supplier_id,
           purchase_id = EXCLUDED.purchase_id,
           amount = EXCLUDED.amount,
           payment_method = EXCLUDED.payment_method,
           payment_date = EXCLUDED.payment_date,
           reference_number = EXCLUDED.reference_number,
           notes = EXCLUDED.notes`,
        [
          paymentClientId,
          databasePurchaseId,
          amount,
          paymentMethod,
          nullIfEmpty(item.date || item.payment_date),
          nullIfEmpty(item.reference_number || item.reference),
          nullIfEmpty(item.notes)
        ]
      );

      const paymentTotal = await client.query(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM supplier_payments WHERE purchase_id = $1`,
        [databasePurchaseId]
      );

      const initialPaid = Number(purchase.initial_paid_amount || 0);
      const cumulativePaid = initialPaid + Number(paymentTotal.rows[0].total || 0);
      const purchaseTotal = Number(purchase.total_amount || 0);

      if (cumulativePaid <= purchaseTotal) {
        await client.query(
          `UPDATE purchases SET paid_amount = $1, payment_status = $2 WHERE id = $3`,
          [cumulativePaid, getPaymentStatus(cumulativePaid, purchaseTotal), databasePurchaseId]
        );
      }

      counts.supplier_payments++;
    }

    // =====================================
    // OTHER INCOME
    // =====================================

    for (const item of otherIncome) {
      const clientId = getClientId(item);
      if (!clientId) continue;
      const typeVal = String(item.incomeType || item.income_type || "").trim();
      const amt = validAmount(item.amount, "other income amount", false);
      if (!typeVal) continue;

      await client.query(
        `INSERT INTO other_income (
          client_id, income_type, amount, income_date, description,
          payment_method, reference_number, created_by_id, created_by_name
        ) VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9)
        ON CONFLICT (client_id) DO UPDATE SET
          income_type = EXCLUDED.income_type,
          amount = EXCLUDED.amount,
          income_date = EXCLUDED.income_date,
          description = EXCLUDED.description,
          payment_method = EXCLUDED.payment_method,
          reference_number = EXCLUDED.reference_number`,
        [
          clientId,
          typeVal,
          amt,
          nullIfEmpty(item.date || item.income_date),
          nullIfEmpty(item.description),
          item.method || item.payment_method || "Cash",
          nullIfEmpty(item.reference || item.reference_number),
          item.createdById ? String(item.createdById) : null,
          nullIfEmpty(item.createdByName)
        ]
      );
      counts.other_income++;
    }

    // =====================================
    // LOANS + LOAN INSTALLMENTS
    // =====================================

    for (const item of loans) {
      const clientId = getClientId(item);
      if (!clientId) continue;
      const lender = String(item.lender || item.lender_name || "").trim();
      if (!lender) continue;

      const resLoan = await client.query(
        `INSERT INTO loans (
          client_id, lender_name, loan_amount, received_date, loan_type,
          payment_method, description, total_installments, remaining_amount,
          status, created_by_id, created_by_name
        ) VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (client_id) DO UPDATE SET
          lender_name = EXCLUDED.lender_name,
          loan_amount = EXCLUDED.loan_amount,
          received_date = EXCLUDED.received_date,
          loan_type = EXCLUDED.loan_type,
          payment_method = EXCLUDED.payment_method,
          description = EXCLUDED.description,
          total_installments = EXCLUDED.total_installments,
          remaining_amount = EXCLUDED.remaining_amount,
          status = EXCLUDED.status
        RETURNING id`,
        [
          clientId,
          lender,
          validAmount(item.amount ?? item.loan_amount ?? 0, "loan amount"),
          nullIfEmpty(item.date || item.received_date),
          item.loanType || item.loan_type || "Business Loan",
          item.method || item.payment_method || "Cash",
          nullIfEmpty(item.description),
          Math.max(1, Math.round(Number(item.totalInstallments ?? item.total_installments ?? 1))),
          validAmount(item.remainingAmount ?? item.remaining_amount ?? item.amount ?? 0, "remaining loan amount"),
          item.status || "Active",
          item.createdById ? String(item.createdById) : null,
          nullIfEmpty(item.createdByName)
        ]
      );
      syncedLoanIds.set(clientId, resLoan.rows[0].id);
      counts.loans++;
    }

    for (const item of loanInstallments) {
      const clientId = getClientId(item);
      if (!clientId) continue;
      const loanClientId = String(item.loanId || item.loan_client_id || "").trim();
      if (!loanClientId) continue;

      let dbLoanId = syncedLoanIds.get(loanClientId);
      if (!dbLoanId) {
        const lres = await client.query("SELECT id FROM loans WHERE client_id = $1 LIMIT 1", [loanClientId]);
        if (lres.rows.length) {
          dbLoanId = lres.rows[0].id;
          syncedLoanIds.set(loanClientId, dbLoanId);
        }
      }

      await client.query(
        `INSERT INTO loan_installments (
          client_id, loan_client_id, loan_id, installment_number,
          amount, paid_amount, due_date, paid_date, status,
          payment_method, interest_amount, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12)
        ON CONFLICT (client_id) DO UPDATE SET
          loan_id = COALESCE(EXCLUDED.loan_id, loan_installments.loan_id),
          installment_number = EXCLUDED.installment_number,
          amount = EXCLUDED.amount,
          paid_amount = EXCLUDED.paid_amount,
          due_date = EXCLUDED.due_date,
          paid_date = EXCLUDED.paid_date,
          status = EXCLUDED.status,
          payment_method = EXCLUDED.payment_method,
          interest_amount = EXCLUDED.interest_amount,
          notes = EXCLUDED.notes`,
        [
          clientId,
          loanClientId,
          dbLoanId || null,
          Math.max(1, Math.round(Number(item.installmentNumber ?? item.installment_number ?? 1))),
          validAmount(item.amount ?? 0, "installment amount"),
          validAmount(item.paidAmount ?? item.paid_amount ?? 0, "installment paid amount"),
          nullIfEmpty(item.dueDate || item.due_date),
          nullIfEmpty(item.paidDate || item.paid_date),
          item.status || "Pending",
          item.method || item.payment_method || "Cash",
          validAmount(item.interestAmount ?? item.interest_amount ?? 0, "interest amount"),
          nullIfEmpty(item.notes)
        ]
      );
      counts.loan_installments++;
    }

    // =====================================
    // ACTIVITY NOTIFICATIONS
    // =====================================

    for (const item of notifications) {
      const clientId = getClientId(item);
      if (!clientId) continue;

      await client.query(
        `INSERT INTO activity_notifications (
          client_id, user_id, user_name, activity_type,
          record_type, record_id, record_number, amount,
          description, is_read, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11::timestamp, CURRENT_TIMESTAMP))
        ON CONFLICT (client_id) DO UPDATE SET
          is_read = EXCLUDED.is_read`,
        [
          clientId,
          item.userId ? String(item.userId) : null,
          nullIfEmpty(item.userName),
          item.activityType || item.activity_type || "Activity",
          nullIfEmpty(item.recordType),
          nullIfEmpty(item.recordId),
          nullIfEmpty(item.recordNumber),
          Number(item.amount || 0),
          nullIfEmpty(item.description),
          Boolean(item.isRead ?? item.is_read ?? false),
          nullIfEmpty(item.createdAt)
        ]
      );
      counts.notifications++;
    }

    const latestUsersResult = await client.query(USER_SELECT_SQL);

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "BizManager central sync completed successfully",
      counts,
      users: latestUsersResult.rows
    });
  } catch (error) {
    if (client) await client.query("ROLLBACK");

    console.error("Central sync error:", error);

    res.status(500).json({
      success: false,
      message: "Central sync failed",
      error: error.message
    });
  } finally {
    if (client) client.release();
  }
});

module.exports = router;
