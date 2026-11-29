
const express = require("express");
const router = express.Router();
const pool = require("../db");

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
          (client_id, name, phone, address)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (client_id)
         DO UPDATE SET
           name = EXCLUDED.name,
           phone = EXCLUDED.phone,
           address = EXCLUDED.address`,
        [
          clientId,
          customer.name.trim(),
          customer.phone || null,
          customer.address || null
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

router.post("/all", async (req, res) => {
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
      supplierPayments = []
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
      supplierPayments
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
      supplier_payments: 0
    };

    const syncedInvoiceIds = new Map();
    const syncedPurchaseIds = new Map();

    // =====================================
    // CUSTOMERS
    // =====================================

    for (const item of customers) {
      if (!item.name?.trim()) continue;

      const id = getClientId(item);

      if (!id) {
        throw new Error("Customer ID missing");
      }

      await client.query(
        `INSERT INTO customers
          (client_id, name, phone, address)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (client_id)
         DO UPDATE SET
           name = EXCLUDED.name,
           phone = EXCLUDED.phone,
           address = EXCLUDED.address`,
        [
          id,
          item.name.trim(),
          item.phone || null,
          item.address || null
        ]
      );

      counts.customers++;
    }

    // =====================================
    // PRODUCTS
    // =====================================

    for (const item of products) {
      if (!item.name?.trim()) continue;

      const id = getClientId(item);

      if (!id) {
        throw new Error("Product ID missing");
      }

      await client.query(
        `INSERT INTO products
          (client_id, name, brand, category, sku,
           purchase_price, sale_price, stock_quantity, minimum_stock)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           name = EXCLUDED.name,
           brand = EXCLUDED.brand,
           category = EXCLUDED.category,
           sku = EXCLUDED.sku,
           purchase_price = EXCLUDED.purchase_price,
           sale_price = EXCLUDED.sale_price,
           stock_quantity = EXCLUDED.stock_quantity,
           minimum_stock = EXCLUDED.minimum_stock`,
        [
          id,
          item.name.trim(),
          item.brand || null,
          item.category || null,
          item.sku || null,
          validAmount(item.buy || 0, "product purchase price"),
          validAmount(item.sale || 0, "product sale price"),
          validAmount(item.qty || 0, "product stock"),
          validAmount(item.min || 0, "minimum stock")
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

      if (!id) {
        throw new Error("Supplier ID missing");
      }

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
          item.company || null,
          item.phone || null,
          item.address || null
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

      if (!id) {
        throw new Error("Expense ID missing");
      }

      const amount = validAmount(item.amount, "expense amount");

      await client.query(
        `INSERT INTO expenses
          (client_id, title, category, amount, expense_date,
           description, payment_method)
         VALUES ($1, $2, $3, $4,
                 COALESCE($5::date, CURRENT_DATE), $6, $7)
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
          item.category || null,
          amount,
          item.date || null,
          item.note || null,
          item.method || "Cash"
        ]
      );

      counts.expenses++;
    }

    // =====================================
    // VEHICLES
    // =====================================

    for (const item of vehicles) {
      if (!item.owner?.trim() || !item.reg?.trim()) continue;

      const id = getClientId(item);

      if (!id) {
        throw new Error("Vehicle ID missing");
      }

      const mileage = Number(item.mileage ?? 0);
      const nextOilChange = Number(item.next ?? 0);

      if (
        !Number.isInteger(mileage) ||
        mileage < 0 ||
        !Number.isInteger(nextOilChange) ||
        nextOilChange < 0
      ) {
        throw new Error("Invalid vehicle mileage");
      }

      const company = item.company?.trim() || null;
      const model = item.model?.trim() || null;

      await client.query(
        `INSERT INTO vehicles
          (client_id, customer_id, vehicle_name,
           registration_number, model, year,
           owner_name, current_mileage, next_oil_change_at)
         VALUES ($1, NULL, $2, $3, $4, NULL, $5, $6, $7)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           vehicle_name = EXCLUDED.vehicle_name,
           registration_number = EXCLUDED.registration_number,
           model = EXCLUDED.model,
           owner_name = EXCLUDED.owner_name,
           current_mileage = EXCLUDED.current_mileage,
           next_oil_change_at = EXCLUDED.next_oil_change_at`,
        [
          id,
          company || model || "Vehicle",
          item.reg.trim(),
          model,
          item.owner.trim(),
          mileage,
          nextOilChange
        ]
      );

      counts.vehicles++;
    }

    // =====================================
    // PURCHASES + PURCHASE ITEMS
    // =====================================

    for (const item of purchases) {
      if (
        typeof item.product !== "string" ||
        !item.product.trim()
      ) {
        console.warn("Purchase skipped: Product name missing", item);
        continue;
      }

      const purchaseId = getClientId(item);

      if (!purchaseId) {
        console.warn("Purchase skipped: ID missing", item);
        continue;
      }

      const quantity = Number(item.qty);
      const cost = Number(item.cost);

      if (!Number.isInteger(quantity) || quantity <= 0) {
        console.warn("Purchase skipped: Invalid quantity", purchaseId);
        continue;
      }

      if (!Number.isFinite(cost) || cost <= 0) {
        console.warn("Purchase skipped: Invalid cost", purchaseId);
        continue;
      }

      const total = quantity * cost;

      // PRODUCT MATCHING

      const productClientId = String(
        item.product_client_id || ""
      ).trim();

      let productResult;

      if (productClientId) {
        productResult = await client.query(
          `SELECT id
           FROM products
           WHERE client_id = $1
           LIMIT 2`,
          [productClientId]
        );
      } else {
        productResult = await client.query(
          `SELECT id
           FROM products
           WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
           LIMIT 2`,
          [item.product.trim()]
        );
      }

      if (productResult.rows.length !== 1) {
        console.warn("Purchase skipped: Product missing or duplicate", {
          purchaseId,
          product: item.product
        });
        continue;
      }

      const productId = productResult.rows[0].id;

      // SUPPLIER MATCHING

      let supplierId = null;

      if (
        typeof item.supplier === "string" &&
        item.supplier.trim() &&
        item.supplier.trim() !== "-"
      ) {
        const supplierResult = await client.query(
          `SELECT id
           FROM suppliers
           WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
           LIMIT 2`,
          [item.supplier.trim()]
        );

        if (supplierResult.rows.length !== 1) {
          console.warn("Purchase skipped: Supplier missing or duplicate", {
            purchaseId,
            supplier: item.supplier
          });
          continue;
        }

        supplierId = supplierResult.rows[0].id;
      }

      // PAYMENT DATA
      // Old local purchases may not contain payment fields.
      // Preserve their existing database payment values.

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

      const initialPaid = hasPaymentData
        ? Number(initialValue ?? 0)
        : null;

      const paidAmount = hasPaymentData
        ? Number(item.paid ?? item.paid_amount ?? initialPaid ?? 0)
        : null;

      if (
        hasPaymentData &&
        (
          !Number.isFinite(initialPaid) ||
          !Number.isFinite(paidAmount) ||
          initialPaid < 0 ||
          paidAmount < initialPaid ||
          paidAmount > total
        )
      ) {
        throw new Error(`Invalid purchase payment: ${purchaseId}`);
      }

      const paymentMethod = item.payment_method || "Cash";

      const paymentStatus = paidAmount === null
        ? null
        : getPaymentStatus(paidAmount, total);

      // PURCHASE HEADER

      const purchaseResult = await client.query(
        `INSERT INTO purchases
          (client_id, supplier_id, invoice_number,
           purchase_date, total_amount, paid_amount,
           initial_paid_amount, payment_method, payment_status)
         VALUES (
           $1, $2, $3,
           COALESCE($4::date, CURRENT_DATE),
           $5,
           COALESCE($6, 0),
           COALESCE($7, 0),
           $8,
           COALESCE($9, 'Unpaid')
         )
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           supplier_id = EXCLUDED.supplier_id,
           invoice_number = EXCLUDED.invoice_number,
           purchase_date = EXCLUDED.purchase_date,
           total_amount = EXCLUDED.total_amount,
           paid_amount = CASE
             WHEN $6::numeric IS NULL
             THEN purchases.paid_amount
             ELSE EXCLUDED.paid_amount
           END,
           initial_paid_amount = CASE
             WHEN $7::numeric IS NULL
             THEN purchases.initial_paid_amount
             ELSE EXCLUDED.initial_paid_amount
           END,
           payment_method = COALESCE($8, purchases.payment_method),
           payment_status = CASE
             WHEN $9::text IS NULL
             THEN purchases.payment_status
             ELSE EXCLUDED.payment_status
           END
         RETURNING id`,
        [
          purchaseId,
          supplierId,
          item.reference && item.reference !== "-"
            ? item.reference
            : null,
          item.date || null,
          total,
          paidAmount,
          initialPaid,
          paymentMethod,
          paymentStatus
        ]
      );

      const dbPurchaseId = purchaseResult.rows[0].id;

      syncedPurchaseIds.set(purchaseId, dbPurchaseId);

      // PURCHASE ITEM
      // Does not change stock: products collection already
      // contains the current local stock quantity.

      const purchaseItemClientId = `${purchaseId}:item`;

      await client.query(
        `INSERT INTO purchase_items
          (client_id, purchase_id, product_id,
           quantity, unit_price, total_price)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (client_id) WHERE client_id IS NOT NULL
         DO UPDATE SET
           purchase_id = EXCLUDED.purchase_id,
           product_id = EXCLUDED.product_id,
           quantity = EXCLUDED.quantity,
           unit_price = EXCLUDED.unit_price,
           total_price = EXCLUDED.total_price`,
        [
          purchaseItemClientId,
          dbPurchaseId,
          productId,
          quantity,
          cost,
          total
        ]
      );

      counts.purchases++;
    }

    // =====================================
    // INVOICES + INVOICE ITEMS
    // =====================================

    for (const item of invoices) {
      const invoiceClientId = getClientId(item);

      if (!invoiceClientId) {
        console.warn("Invoice skipped: ID missing", item);
        continue;
      }

      const invoiceNumber = String(
        item.invoice_number || item.id || ""
      ).trim();

      if (!invoiceNumber) {
        throw new Error(
          `Invoice number missing for ${invoiceClientId}`
        );
      }

      // CUSTOMER MATCHING

      const customerName = String(
        item.customer || item.customer_name || ""
      ).trim();

      const customerPhone = String(item.phone || "").trim();

      let customerId = null;

      if (customerName) {
        const customerResult = await client.query(
          `SELECT id
           FROM customers
           WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
             AND COALESCE(phone, '') = $2
           ORDER BY id
           LIMIT 1`,
          [customerName, customerPhone]
        );

        if (customerResult.rows.length > 0) {
          customerId = customerResult.rows[0].id;
        } else {
          const customerClientId =
            `invoice-customer:${invoiceClientId}`;

          const newCustomer = await client.query(
            `INSERT INTO customers
              (client_id, name, phone)
             VALUES ($1, $2, $3)
             ON CONFLICT (client_id)
             DO UPDATE SET
               name = EXCLUDED.name,
               phone = EXCLUDED.phone
             RETURNING id`,
            [
              customerClientId,
              customerName,
              customerPhone || null
            ]
          );

          customerId = newCustomer.rows[0].id;
        }
      }

      // VEHICLE MATCHING

      const vehicleValue = String(item.vehicle || "").trim();

      let vehicleId = null;

      if (vehicleValue && vehicleValue !== "-") {
        const vehicleResult = await client.query(
          `SELECT id
           FROM vehicles
           WHERE registration_number = $1
              OR vehicle_name = $1
           ORDER BY id
           LIMIT 1`,
          [vehicleValue]
        );

        if (vehicleResult.rows.length) {
          vehicleId = vehicleResult.rows[0].id;
        }
      }

      // INVOICE AMOUNTS

      const subtotal = validAmount(
        item.subtotal ?? 0,
        "invoice subtotal"
      );

      const discount = validAmount(
        item.discount ?? 0,
        "invoice discount"
      );

      const tax = validAmount(
        item.tax ?? 0,
        "invoice tax"
      );

      const totalAmount = validAmount(
        item.total ?? item.total_amount ?? 0,
        "invoice total"
      );

      const paidAmount = validAmount(
        item.paid ?? item.paid_amount ?? 0,
        "invoice paid amount"
      );

      if (paidAmount > totalAmount) {
        throw new Error(
          `Invoice payment exceeds total: ${invoiceClientId}`
        );
      }

      const paymentStatus = getPaymentStatus(
        paidAmount,
        totalAmount
      );

      // INVOICE HEADER

      const invoiceResult = await client.query(
        `INSERT INTO invoices
          (client_id, invoice_number, customer_id, vehicle_id,
           invoice_date, subtotal, discount, tax,
           total_amount, paid_amount, payment_status)
         VALUES (
           $1, $2, $3, $4,
           COALESCE($5::timestamp, CURRENT_TIMESTAMP),
           $6, $7, $8, $9, $10, $11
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
           payment_status = EXCLUDED.payment_status
         RETURNING id`,
        [
          invoiceClientId,
          invoiceNumber,
          customerId,
          vehicleId,
          item.date || null,
          subtotal,
          discount,
          tax,
          totalAmount,
          paidAmount,
          paymentStatus
        ]
      );

      const databaseInvoiceId = invoiceResult.rows[0].id;

      syncedInvoiceIds.set(
        invoiceClientId,
        databaseInvoiceId
      );

      // INVOICE ITEMS

      let invoiceItems = Array.isArray(item.items)
        ? item.items
        : [];

      if (
        invoiceItems.length === 0 &&
        String(item.service || "").trim()
      ) {
        invoiceItems = [{
          product: item.service,
          qty: 1,
          price: totalAmount,
          total: totalAmount
        }];
      }

      for (let index = 0; index < invoiceItems.length; index++) {
        const line = invoiceItems[index] || {};

        const itemName = String(
          line.product || line.item_name || line.name || ""
        ).trim();

        if (!itemName) continue;

        const quantity = Number(
          line.qty ?? line.quantity ?? 1
        );

        const unitPrice = Number(
          line.price ?? line.unit_price ?? 0
        );

        const lineTotal = Number(
          line.total ??
          line.total_price ??
          quantity * unitPrice
        );

        if (
          !Number.isInteger(quantity) ||
          quantity <= 0 ||
          !Number.isFinite(unitPrice) ||
          unitPrice < 0 ||
          !Number.isFinite(lineTotal) ||
          lineTotal < 0
        ) {
          throw new Error(
            `Invalid invoice item in invoice ${invoiceClientId}`
          );
        }

        // PRODUCT MATCHING FOR COST

        const productClientId = String(
          line.product_client_id || ""
        ).trim();

        let productResult;

        if (productClientId) {
          productResult = await client.query(
            `SELECT id, purchase_price
             FROM products
             WHERE client_id = $1
             LIMIT 1`,
            [productClientId]
          );
        } else {
          productResult = await client.query(
            `SELECT id, purchase_price
             FROM products
             WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
             ORDER BY id
             LIMIT 1`,
            [itemName]
          );
        }

        const productId = productResult.rows.length
          ? productResult.rows[0].id
          : null;

        const unitCost = validAmount(
          line.unit_cost ??
          line.cost ??
          productResult.rows[0]?.purchase_price ??
          0,
          "invoice item unit cost"
        );

        const itemClientId =
          `${invoiceClientId}:item:${index}`;

        await client.query(
          `INSERT INTO invoice_items
            (client_id, invoice_id, product_id, item_name,
             quantity, unit_price, total_price, unit_cost)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (client_id) WHERE client_id IS NOT NULL
           DO UPDATE SET
             invoice_id = EXCLUDED.invoice_id,
             product_id = EXCLUDED.product_id,
             item_name = EXCLUDED.item_name,
             quantity = EXCLUDED.quantity,
             unit_price = EXCLUDED.unit_price,
             total_price = EXCLUDED.total_price,
             unit_cost = EXCLUDED.unit_cost`,
          [
            itemClientId,
            databaseInvoiceId,
            productId,
            itemName,
            quantity,
            unitPrice,
            lineTotal,
            unitCost
          ]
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

      if (!paymentClientId) {
        console.warn("Payment skipped: ID missing", item);
        continue;
      }

      const localInvoiceId = String(
        item.invoice || item.invoice_id || ""
      ).trim();

      if (!localInvoiceId) {
        console.warn(
          "Payment skipped: invoice ID missing",
          paymentClientId
        );
        continue;
      }

      let databaseInvoiceId =
        syncedInvoiceIds.get(localInvoiceId);

      if (!databaseInvoiceId) {
        const invoiceLookup = await client.query(
          `SELECT id
           FROM invoices
           WHERE client_id = $1
           LIMIT 1`,
          [localInvoiceId]
        );

        if (!invoiceLookup.rows.length) {
          console.warn(
            "Payment skipped: linked invoice not found",
            paymentClientId
          );
          continue;
        }

        databaseInvoiceId = invoiceLookup.rows[0].id;

        syncedInvoiceIds.set(
          localInvoiceId,
          databaseInvoiceId
        );
      }

      const amount = validAmount(
        item.amount,
        "customer payment",
        false
      );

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
          item.date || item.payment_date || null,
          item.reference_number || null,
          item.notes || null
        ]
      );

      counts.payments++;
    }

    // =====================================
    // SUPPLIER PAYMENTS
    // =====================================

    for (const item of supplierPayments) {
      const paymentClientId = getClientId(item);

      if (!paymentClientId) {
        throw new Error("Supplier payment ID missing");
      }

      const localPurchaseId = String(
        item.purchase || item.purchase_id || ""
      ).trim();

      if (!localPurchaseId) {
        throw new Error(
          `Purchase ID missing for supplier payment ${paymentClientId}`
        );
      }

      let databasePurchaseId =
        syncedPurchaseIds.get(localPurchaseId);

      if (!databasePurchaseId) {
        const lookup = await client.query(
          `SELECT id
           FROM purchases
           WHERE client_id = $1
           LIMIT 1`,
          [localPurchaseId]
        );

        if (!lookup.rows.length) {
          console.warn(
            "Supplier payment skipped: purchase not found",
            paymentClientId
          );
          continue;
        }

        databasePurchaseId = lookup.rows[0].id;
      }

      const amount = validAmount(
        item.amount,
        "supplier payment",
        false
      );

      const paymentMethod =
        item.method || item.payment_method || "Cash";

      const purchaseLookup = await client.query(
        `SELECT id, total_amount, initial_paid_amount
         FROM purchases
         WHERE id = $1
         FOR UPDATE`,
        [databasePurchaseId]
      );

      if (!purchaseLookup.rows.length) {
        throw new Error(
          `Purchase not found for supplier payment ${paymentClientId}`
        );
      }

      const purchase = purchaseLookup.rows[0];

      // Save payment history.
      // Upsert makes repeated offline sync safe.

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
          item.date || item.payment_date || null,
          item.reference_number || item.reference || null,
          item.notes || null
        ]
      );

      // Recalculate total paid from initial payment + history.

      const paymentTotal = await client.query(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM supplier_payments
         WHERE purchase_id = $1`,
        [databasePurchaseId]
      );

      const initialPaid = Number(
        purchase.initial_paid_amount || 0
      );

      const cumulativePaid =
        initialPaid + Number(paymentTotal.rows[0].total || 0);

      const purchaseTotal = Number(
        purchase.total_amount || 0
      );

      if (cumulativePaid > purchaseTotal) {
        throw new Error(
          `Supplier payments exceed purchase total: ${paymentClientId}`
        );
      }

      await client.query(
        `UPDATE purchases
         SET paid_amount = $1,
             payment_status = $2
         WHERE id = $3`,
        [
          cumulativePaid,
          getPaymentStatus(cumulativePaid, purchaseTotal),
          databasePurchaseId
        ]
      );

      counts.supplier_payments++;
    }

    // =====================================
    // COMMIT
    // =====================================

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Central sync completed successfully",
      counts
    });

  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("Central sync error:", error);

    res.status(500).json({
      success: false,
      message: "Central sync failed",
      error: error.message
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});

module.exports = router;
