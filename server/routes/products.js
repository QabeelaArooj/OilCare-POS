
const express = require("express");
const router = express.Router();
const pool = require("../db");

// Get all products
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM products ORDER BY id DESC"
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Get products error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch products"
    });
  }
});

// Add a product
router.post("/", async (req, res) => {
  try {
    const {
      name,
      brand,
      category,
      viscosity,
      sku,
      purchase_price,
      sale_price,
      stock_quantity,
      minimum_stock
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Product name is required"
      });
    }

    const result = await pool.query(
      `INSERT INTO products
        (name, brand, category, viscosity, sku,
         purchase_price, sale_price, stock_quantity, minimum_stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        name.trim(),
        brand || null,
        category || null,
        viscosity || null,
        sku || null,
        Number(purchase_price || 0),
        Number(sale_price || 0),
        Number(stock_quantity || 0),
        Number(minimum_stock || 0)
      ]
    );

    res.status(201).json({
      success: true,
      message: "Product added successfully",
      product: result.rows[0]
    });
  } catch (error) {
    console.error("Add product error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to add product"
    });
  }
});

module.exports = router;
