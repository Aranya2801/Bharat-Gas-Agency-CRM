# Bharat Gas Agency CRM

A booking, delivery and stock tool for a Bharat Gas LPG distributor, plus the models behind it: refill forecasting, a score for domestic cylinders that are probably going to commercial use, delivery trip planning, and reorder points.

It is modelled on how a distributorship in Siliguri runs day to day. Everything runs in the browser. There is no backend, and the demo data is simulated (no real customer is in this repo).

Live demo: https://aranya2801.github.io/Bharat-Gas-Agency-CRM/ (sign in with one of the demo logins listed under [Running it](#running-it)).

![Dashboard](docs/screenshots/dashboard.png)

## What it does

Day-to-day work:

- Customers: register connections (domestic, PMUY, commercial, DBC), KYC status, block or unblock, CSV export.
- Bookings: one open booking per connection, minimum gap between refills (15 days single cylinder, 7 days DBC), cancel, deliver with the customer's 4-digit code, GST invoice as PDF (5% domestic, 18% commercial, split into CGST and SGST).
- Delivery trips: groups the waiting bookings into vehicle trips and sends a trip out with one click.
- Stock: full, empty and defective cylinders per size, receipts from the plant, and a suggested minimum stock level.
- Roles: admin, operator and delivery staff see different pages.

The modelling side:

| Where | What | Compared with |
|---|---|---|
| Dashboard, customer card | Next refill date with an 80% range, chance of booking in the next few days | "same as last time", customer average, EWMA, gradient boosting |
| Dashboard | Homes likely to run out in the next 3 days (SMS reminder list) | |
| Customers, Insights | Domestic connections that burn far more gas than similar homes and book like clockwork | the 12-refills-a-year rule, isolation forest |
| Delivery trips | Clarke-Wright savings + 2-opt | nearest-stop-first |
| Stock | Reorder point from the refill forecasts | a week of sales, 28-day moving average |

Results on five simulated books of 1,500 connections each (details in [research/paper.md](research/paper.md)):

| | Baseline | This project |
|---|---|---|
| Next-refill error (MAE, days) | 10.97 (same as last gap) | 8.05 |
| Diverters found in first 60 visits | 67% (quota rule) | 89% |
| Delivery km per day | 67.0 (nearest stop first) | 53.7 |
| Stock-out rate at a 95% target | 6.8% (moving average) | 1.5% |

The diversion numbers are against planted diverters in the simulator, so treat them as a sanity check rather than a field result. The paper explains why.

## Screenshots

| Delivery trips | Insights |
|---|---|
| ![Trips](docs/screenshots/trips.png) | ![Insights](docs/screenshots/insights.png) |

![Customer card](docs/screenshots/customer.png)

## Running it

Needs Node 20.19 or newer (22 LTS works).

```bash
git clone https://github.com/Aranya2801/Bharat-Gas-Agency-CRM.git
cd Bharat-Gas-Agency-CRM
npm install
npm run dev          # http://localhost:3000
```

Demo logins (also on the login page as buttons):

| Role | Email | Password |
|---|---|---|
| Admin | admin@bharatgas.in | admin123 |
| Operator | operator@bharatgas.in | operator123 |
| Delivery | agent@bharatgas.in | agent123 |

Changes are kept in your browser's localStorage. Settings has a button to reset the demo data.

Other scripts:

```bash
npm test             # vitest: models, GST split, booking rules
npm run lint
npm run build        # static build in dist/, works from any folder (hash routing)
```

### Experiments

```bash
npm run export-data                    # simulated books -> research/data/seed_1..5
pip install -r research/requirements.txt
python research/run_all.py             # about a minute, writes research/results and research/figures
python research/run_all.py routing     # or just one experiment
```

The Python code in `research/lpg.py` is a port of `src/lib`, so the numbers in the paper and on the Insights page come from the same methods.

## Layout

```
src/
  lib/
    forecast.ts      refill gap model (pooled lognormal + month effects), due probabilities, hold-out test
    diversion.ts     peer-group burn rate and regularity scores
    routing.ts       nearest neighbour, Clarke-Wright, 2-opt
    inventory.ts     reorder point from per-customer booking probabilities
    billing.ts       GST split, invoice numbers
    invoice.ts       PDF invoice (jsPDF)
    stats.ts         normal CDF/inverse, MAD, seeded RNG
  data/generate.ts   the simulator (consumption model is described at the top of the file)
  store/             zustand store; saves only your edits on top of the generated data
  pages/             one file per screen
tests/               vitest
research/            experiments, results, figures, paper.md
scripts/             CSV export for the experiments
```

## Things I would do next

- A small Node or FastAPI backend with Postgres, so more than one person can use it, and a proper login.
- Real road distances (OSRM) and time windows for the trip planner.
- Treat customers who stop booking as censored data instead of dropping them.
- Try the models on real booking history. The forecasting part only needs booking dates, so even an export from the distributor software would do.

## License

MIT
