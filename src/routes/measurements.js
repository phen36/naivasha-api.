const express = require("express");
const pool = require("../db/pool");

const router = express.Router();

// Maps the wide fact_measurements columns to their dim_parameter IDs,
// so a single submission can also populate fact_long automatically.
const PARAMETER_ID_MAP = {
  nitrates_mg_l: 1,
  nitrites_mg_l: 2,
  ammonia_mg_l: 3,
  orthophosphates_mg_l: 4,
  tn_mg_l: 5,
  tp_mg_l: 6,
  bod_mg_l: 7,
  cod_mg_l: 8,
  tss_mg_l: 9,
  turbidity_ntu: 10,
  // 6 new parameters (Saved to fact_long only)
  do_mg_l: 11,
  ph: 12,
  chl_a_ug_l: 13,
  tds_mg_l: 14,
  sediment_load_ton_day: 15,
  discharge_m3_s: 16,
};

/**
 * Helper to find an existing period_id for a given period string (e.g. "Jul-2026")
 * or create a new record in dim_period if it doesn't exist.
 */
async function getOrCreatePeriodId(client, periodName) {
  const existRes = await client.query(
    "SELECT period_id FROM dim_period WHERE period = $1",
    [periodName]
  );
  if (existRes.rows.length > 0) {
    return existRes.rows[0].period_id;
  }

  let year = new Date().getFullYear();
  let season = "Unknown";
  let sort_order = 0;

  const parts = periodName.split("-");
  if (parts.length === 2) {
    season = parts[0];
    const parsedYear = parseInt(parts[1], 10);
    if (!isNaN(parsedYear)) year = parsedYear;
  }

  const sortRes = await client.query(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_sort FROM dim_period"
  );
  sort_order = sortRes.rows[0].next_sort;

  const idRes = await client.query(
    "SELECT COALESCE(MAX(period_id), 0) + 1 AS next_id FROM dim_period"
  );
  const nextId = idRes.rows[0].next_id;

  const insertRes = await client.query(
    `INSERT INTO dim_period (period_id, period, year, season, sort_order)
     VALUES ($1, $2, $3, $4, $5) RETURNING period_id`,
    [nextId, periodName, year, season, sort_order]
  );
  return insertRes.rows[0].period_id;
}

// POST /api/measurements
router.post("/measurements", async (req, res) => {
  const {
    period, // String from Android app
    source_id,
    date_sampled,
    nitrates_mg_l,
    nitrites_mg_l,
    ammonia_mg_l,
    orthophosphates_mg_l,
    tn_mg_l,
    tp_mg_l,
    bod_mg_l,
    cod_mg_l,
    tss_mg_l,
    turbidity_ntu,
    // 6 new parameters
    do_mg_l,
    ph,
    chl_a_ug_l,
    tds_mg_l,
    sediment_load_ton_day,
    discharge_m3_s,
  } = req.body;

  if (!period || !source_id || !date_sampled) {
    return res
      .status(400)
      .json({ error: "period, source_id, and date_sampled are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const periodId = await getOrCreatePeriodId(client, period);

    const maxResult = await client.query(
      "SELECT COALESCE(MAX(sample_id), 0) + 1 AS next_id FROM fact_measurements"
    );
    const sampleId = maxResult.rows[0].next_id;

    // Insert into fact_measurements (Summary table)
    // Note: TSS and Turbidity columns exist here too.
    const insertMeasurement = await client.query(
      `INSERT INTO fact_measurements (
         sample_id, period_id, source_id, date_sampled,
         nitrates_mg_l, nitrites_mg_l, ammonia_mg_l, orthophosphates_mg_l,
         tn_mg_l, tp_mg_l, bod_mg_l, cod_mg_l, tss_mg_l, turbidity_ntu
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        sampleId,
        periodId,
        source_id,
        date_sampled,
        nitrates_mg_l ?? null,
        nitrites_mg_l ?? null,
        ammonia_mg_l ?? null,
        orthophosphates_mg_l ?? null,
        tn_mg_l ?? null,
        tp_mg_l ?? null,
        bod_mg_l ?? null,
        cod_mg_l ?? null,
        tss_mg_l ?? null,
        turbidity_ntu ?? null,
      ]
    );

    // Populate fact_long for every parameter that was actually provided (all 16)
    const values = {
      nitrates_mg_l,
      nitrites_mg_l,
      ammonia_mg_l,
      orthophosphates_mg_l,
      tn_mg_l,
      tp_mg_l,
      bod_mg_l,
      cod_mg_l,
      tss_mg_l,
      turbidity_ntu,
      do_mg_l,
      ph,
      chl_a_ug_l,
      tds_mg_l,
      sediment_load_ton_day,
      discharge_m3_s,
    };

    for (const [column, value] of Object.entries(values)) {
      if (value !== undefined && value !== null) {
        const parameterId = PARAMETER_ID_MAP[column];
        await client.query(
          `INSERT INTO fact_long (sample_id, period_id, source_id, date_sampled, parameter_id, value_mg_l)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [sampleId, periodId, source_id, date_sampled, parameterId, value]
        );
      }
    }

    await client.query("COMMIT");
    res.status(201).json(insertMeasurement.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Failed to save measurement" });
  } finally {
    client.release();
  }
});

// GET /api/measurements/recent?limit=20
router.get("/measurements/recent", async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 20;
  try {
    const result = await pool.query(
      `SELECT fm.*, ds.source_name, dp.period,
              COALESCE(
                jsonb_object_agg(dpm.parameter_name, fl.value_mg_l)
                  FILTER (WHERE dpm.parameter_name IS NOT NULL),
                '{}'::jsonb
              ) AS extra_parameters
       FROM fact_measurements fm
       JOIN dim_source ds ON ds.source_id = fm.source_id
       JOIN dim_period dp ON dp.period_id = fm.period_id
       LEFT JOIN fact_long fl ON fl.sample_id = fm.sample_id
       LEFT JOIN dim_parameter dpm ON dpm.parameter_id = fl.parameter_id
       GROUP BY fm.sample_id, fm.period_id, fm.source_id, fm.date_sampled,
                fm.lab_sample_no, fm.nitrates_mg_l, fm.nitrites_mg_l,
                fm.ammonia_mg_l, fm.orthophosphates_mg_l, fm.tn_mg_l,
                fm.tp_mg_l, fm.bod_mg_l, fm.cod_mg_l, fm.tss_mg_l,
                fm.turbidity_ntu, ds.source_name, dp.period
       ORDER BY fm.sample_id DESC
       LIMIT $1`,
      [limit]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch recent measurements" });
  }
});

module.exports = router;
