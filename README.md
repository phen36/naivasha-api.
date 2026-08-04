# Naivasha Water Quality API

A small Node/Express REST API that sits between your Android data-entry app
and your PostgreSQL database (`naivasha_water_quality`). The Android app
never talks to Postgres directly — it calls this API over HTTP.

## Setup

1. Install dependencies:
   ```
   npm install
   ```

2. Copy `.env.example` to `.env` and adjust if your DB credentials differ:
   ```
   copy .env.example .env
   ```
   (Already pre-filled with `127.0.0.1`, `naivasha_water_quality`, `postgres` / `123123`.)

3. Start the server:
   ```
   npm start
   ```
   You should see:
   ```
   Naivasha water quality API running on port 3000
   Health check: http://localhost:3000/api/health
   ```

4. Test it in a browser or with curl:
   ```
   curl http://localhost:3000/api/health
   ```

## Endpoints

| Method | Path                        | Purpose                                      |
|--------|-----------------------------|-----------------------------------------------|
| GET    | `/api/health`               | Check the API is running                      |
| GET    | `/api/periods`               | List all sampling periods (for a dropdown)     |
| GET    | `/api/sources`                | List all sample sources/stations               |
| GET    | `/api/parameters`             | List all measured parameters + units            |
| GET    | `/api/locations`               | List all mapped station locations (lat/long)     |
| POST   | `/api/measurements`            | Submit a new water quality sample                |
| GET    | `/api/measurements/recent`      | List the most recently submitted samples         |

### Example: submitting a sample

```
POST /api/measurements
Content-Type: application/json

{
  "period_id": 1,
  "source_id": 3,
  "date_sampled": "2026-07-18",
  "lab_sample_no": "LN-2026-045",
  "nitrates_mg_l": 0.45,
  "nitrites_mg_l": 0.01,
  "ammonia_mg_l": 0.03,
  "orthophosphates_mg_l": 0.05,
  "tn_mg_l": 0.6,
  "tp_mg_l": 0.07,
  "bod_mg_l": 8.5,
  "cod_mg_l": 15.0
}
```

Any parameter field can be left out if it wasn't measured for that sample.
The API automatically writes to both `fact_measurements` (wide format) and
`fact_long` (long format used by some of your Power BI visuals).

## Connecting from an Android emulator or real phone

- **Android Emulator**: use `http://10.0.2.2:3000/api/...` instead of
  `localhost` — the emulator maps `10.0.2.2` to your computer's `localhost`.
- **Real Android phone on the same Wi-Fi**: find your computer's local IP
  (Command Prompt: `ipconfig`, look for "IPv4 Address" e.g. `192.168.1.42`)
  and use `http://192.168.1.42:3000/api/...` from the phone.
- Your Windows Firewall may need to allow Node.js / port 3000 for the phone
  to reach it — if requests time out, check Windows Defender Firewall →
  Allow an app through firewall.

## Known limitation

`sample_id` in `fact_measurements` was originally populated manually (not an
auto-incrementing column), so this API computes the next ID as
`MAX(sample_id) + 1` inside a transaction. This works fine for a single
person/team entering data at a time. If multiple people will submit samples
simultaneously in the future, convert `sample_id` to a proper
`GENERATED ALWAYS AS IDENTITY` column to avoid ID collisions under real
concurrency.
