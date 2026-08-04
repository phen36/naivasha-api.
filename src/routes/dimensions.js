const express = require("express");
const pool = require("../db/pool");

const router = express.Router();

// GET /api/periods
router.get("/periods", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT period_id, period, year, season, sort_order FROM dim_period ORDER BY sort_order"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch periods" });
  }
});

// GET /api/sources
router.get("/sources", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT source_id, source_name, source_type FROM dim_source ORDER BY source_name"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch sources" });
  }
});

// GET /api/parameters
router.get("/parameters", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT parameter_id, parameter_name, unit FROM dim_parameter ORDER BY parameter_id"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch parameters" });
  }
});

// GET /api/locations
router.get("/locations", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT location_id, station_name, latitude, longitude, altitude_masl, station_type, catchment FROM dim_location ORDER BY station_name"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch locations" });
  }
});

module.exports = router;
