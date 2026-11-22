
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    message: "Oil Change POS Backend is running!",
    status: "Success"
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    database: "Not connected yet"
  });
});

const PORT = 5000;

app.listen(PORT, () => {
  console.log(`Oil Change POS Server running on port ${PORT}`);
});
