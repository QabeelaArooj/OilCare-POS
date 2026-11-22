
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// Test route
app.get("/", (req, res) => {
  res.json({
    message: "OilCare POS Backend is running!",
    status: "success"
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    server: "Online",
    database: "Not connected yet"
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`OilCare server running on port ${PORT}`);
});
