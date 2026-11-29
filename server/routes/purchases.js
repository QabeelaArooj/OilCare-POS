
const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get all purchases
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.*,
        s.name AS supplier_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      ORDER BY p.id DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Fetch purchases error:", error);
    res.status(500).json({
      message: "Failed to fetch purchases",
      error: error.message
    });
  }
});

// Add purchase
router.post("/", async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      supplier_id,
      invoice_number,
      purchase_date,
      product_id,
      quantity,
      unit_price,
      paid_amount
    } = req.body;

    if (!Number.isInteger(Number(supplier_id)) || Number(supplier_id) <= 0) {
      return res.status(400).json({
        message: "Valid supplier ID is required"
      });
    }

    if (!Number.isInteger(Number(product_id)) || Number(product_id) <= 0) {
      return res.status(400).json({
        message: "Valid product ID is required"
      });
    }

    if (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      return res.status(400).json({
        message: "Valid quantity is required"
      });
    }

    if (!Number.isFinite(Number(unit_price)) || Number(unit_price) < 0) {
      return res.status(400).json({
        message: "Valid unit price is required"
      });
    }

    if (!Number.isFinite(Number(paid_amount)) || Number(paid_amount) < 0) {
      return res.status(400).json({
        message: "Valid paid amount is required"
      });
    }

    const total_amount = Number(quantity) * Number(unit_price);

    if (Number(paid_amount) > total_amount) {
      return res.status(400).json({
        message: "Paid amount cannot exceed total amount"
      });
    }

    const payment_status =
      Number(paid_amount) === 0
        ? "Unpaid"
        : Number(paid_amount) >= total_amount
          ? "Paid"
          : "Partial";

    await client.query("BEGIN");

    // Check supplier
    const supplier = await client.query(
      "SELECT id FROM suppliers WHERE id = $1",
      [Number(supplier_id)]
    );

    if (supplier.rows.length === 0) {
      throw new Error("Supplier not found");
    }

    // Check product
    const product = await client.query(
      "SELECT id FROM products WHERE id = $1 FOR UPDATE",
      [Number(product_id)]
    );

    if (product.rows.length === 0) {
      throw new Error("Product not found");
    }

    // Save purchase
    const purchaseResult = await client.query(
      `INSERT INTO purchases
       (supplier_id, invoice_number, purchase_date,
        total_amount, paid_amount, payment_status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        Number(supplier_id),
        invoice_number || null,
        purchase_date || new Date().toISOString().slice(0, 10),
        total_amount,
        Number(paid_amount),
        payment_status
      ]
    );

    const purchase = purchaseResult.rows[0];

    // Save purchase item
    const itemResult = await client.query(
      `INSERT INTO purchase_items
       (purchase_id, product_id, quantity, unit_price, total_price)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        purchase.id,
        Number(product_id),
        Number(quantity),
        Number(unit_price),
        total_amount
      ]
    );

    // Increase product stock
    await client.query(
      `UPDATE products
       SET stock_quantity = COALESCE(stock_quantity, 0) + $1,
           purchase_price = $2
       WHERE id = $3`,
      [
        Number(quantity),
        Number(unit_price),
        Number(product_id)
      ]
    );

    await client.query("COMMIT");

    res.status(201).json({
      message: "Purchase added successfully",
      purchase,
      item: itemResult.rows[0],
      stock_added: Number(quantity)
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Add purchase error:", error);

    res.status(500).json({
      message: "Failed to add purchase",
      error: error.message
    });

  } finally {
    client.release();
  }
});

module.exports = router;
