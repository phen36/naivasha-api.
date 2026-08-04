require("dotenv").config();
const express = require("express");
const cors = require("cors");

const dimensionsRouter = require("./routes/dimensions");
const measurementsRouter = require("./routes/measurements");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Simple health check — useful for the Android app to verify connectivity
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", dimensionsRouter);
app.use("/api", measurementsRouter);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Naivasha water quality API running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
});
