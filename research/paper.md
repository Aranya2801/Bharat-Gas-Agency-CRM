# Forecasting refills, finding diverted cylinders and planning trips at an LPG distributorship

Aranya Ghosh

## Abstract

An Indian LPG distributor handles a few thousand household connections, a smaller number of commercial ones, two or three delivery vehicles and a godown that is refilled from the bottling plant every couple of days. Most of the daily decisions (how much to indent, which homes to remind, who to send where) are made from habit. This project builds those decisions into the CRM and tests each one against the simple rule it replaces. On five simulated books of 1,500 connections each, a pooled lognormal model of the gap between refills predicts the next booking with a mean absolute error of 8.1 days against 11.0 days for "same as last time", and its 80% intervals cover 78% of outcomes. A peer-group score for domestic connections that burn too much gas, too regularly, finds 89% of planted diverters in the first 60 homes visited (average precision 0.93), compared with 0.72 for the usual "more than 12 refills a year" rule. Clarke-Wright savings with 2-opt cuts daily delivery distance by 19% compared with a greedy nearest-stop order. A reorder point built from the refill forecasts runs out of stock on 1.5% of review days at a 95% target, while the common moving-average rule misses the target at 6.8%. All of this runs in the browser with no backend.

## 1. Setting

The distributor this is modelled on is in Siliguri, West Bengal. The working day looks roughly like this:

- Customers book a refill by IVRS, SMS, WhatsApp or the oil company app. The booking reaches the agency's system and waits for dispatch.
- Each morning the slips are split by locality and handed to delivery staff on three-wheelers that carry around two dozen cylinders. The customer gives a four-digit code on delivery.
- Full cylinders come from the plant against an indent; the truck takes empties back. The plant lead time is one to three days.

Three problems kept coming up while building the app:

1. The godown either runs short in the winter or sits on far too much stock in the summer, because the indent is based on "about a week of sales".
2. Domestic cylinders cost less than commercial ones, so some domestic connections are used to supply tea stalls, sweet shops and small hotels. The distributor has to answer for this in audits, but has no cheap way to decide whose door to knock on.
3. Trip order is decided by the delivery staff. It works, but nobody knows how many kilometres it costs.

## 2. Data

No real customer data is used or published. The app and the experiments share one generator (`src/data/generate.ts`, exported to CSV by `npm run export-data`). It is simple on purpose, and every assumption is written down here so the results can be judged against it.

- A household burns gas at `(0.12 + 0.07 * members) * u` kg per day, with `u ~ LogNormal(0, 0.25)` per home. A family of four empties a 14.2 kg cylinder in about five weeks.
- Use rises in winter: the rate is multiplied by `1 + 0.12 * cos(2 * pi * month / 12)`, peaking in January.
- Each gap between refills gets multiplicative noise, `LogNormal(0, 0.14)`.
- About 22% of domestic connections are PMUY (Pradhan Mantri Ujjwala Yojana). They burn about half as much and book less regularly (noise 0.28).
- About 7% of connections are commercial (19 kg, 1 to 4 cylinders per booking).
- About 5% of regular 14.2 kg domestic connections are diverters. They burn 1.9 to 3.0 times the normal rate with low noise (0.06), because a shop reorders on a schedule.
- 10% of connections joined during the 540-day window, so some homes have very little history.
- 1.5% of bookings are cancelled and re-booked within three days.

Each seed gives 1,500 connections and about 22,500 bookings. Five seeds are used throughout.

The biggest caveat is in the diverter model. Diverters are planted to differ in exactly the two ways the detector looks at. Section 4.2 should be read as "the detector finds what it is built to find, and the simple rules do not", not as a measured hit rate in the field.

## 3. Methods

### 3.1 Refill gaps

For customer *i* let *y* be the log of days per kg delivered between two consecutive bookings. Working per kg puts a hotel that takes three cylinders and a home that takes one on the same scale.

```
y_ik = theta_i + s_month(k) + e_ik,    e_ik ~ N(0, sigma^2)
theta_i ~ N(mu_g, tau_g^2),             g = peer group (scheme x family size, or commercial)
```

`sigma^2` is pooled within customers, the month effects `s` are the average deviation of a gap from the customer's own mean grouped by start month (lightly smoothed), and `mu_g`, `tau_g^2` come from the method of moments within each group. The posterior mean of `theta_i` is a precision-weighted mix of the customer's own mean and the group mean (Efron and Morris, 1975). A customer with two gaps is pulled most of the way to the group; one with twenty is barely moved.

The next gap is lognormal with location `theta_i + s_month + log(kg)` and variance `sigma^2 + Var(theta_i | data)`. Two things are read off it:

- a point forecast (the median) and an 80% interval, shown on the customer card;
- `P(book within h days | no booking in the e days since the last one)`, which drives the reminder list and the stock plan.

A gradient boosting regressor on lagged gaps and household features is included as a general-purpose comparison.

### 3.2 Diversion score

For each domestic connection with at least four bookings in the past year:

- burn rate `r` = kg delivered (all but the last cylinder) / days between first and last booking;
- regularity `c` = coefficient of variation of the gaps.

Within each peer group, `z_rate` is the robust z-score (median and MAD) of `log r`, and `z_reg` is the negative robust z-score of `log(c + 0.01)`. The score is `z_rate + 0.5 * max(0, z_reg)`. Medians are used so that the diverters themselves do not drag the baseline up. A home above 3 is shown as "review" with plain-language reasons, for example "uses 2.6x the gas of similar homes; books at very regular intervals".

A quota term (`refills - 12`) was tried and left out of the score. Large joint families pass 12 refills honestly, and adding it lowered precision (table 2). It is still listed as a reason when it applies.

### 3.3 Trips

Each day's bookings form a capacitated vehicle routing problem from one depot. Distances are great-circle distance times 1.35 to allow for the road network. Clarke-Wright savings (Clarke and Wright, 1964) builds the trips, then 2-opt (Croes, 1958) untangles each one. The baseline is a greedy nearest-unvisited-stop rule, which is about what a delivery person does without a plan.

### 3.4 Reorder point

Over a lead time of *L* days, customer *i* books with probability `p_i` from 3.1. Treating customers as independent, demand has mean `sum p_i q_i` and variance `sum p_i (1 - p_i) q_i^2`, so the reorder point is `mean + z * sd`. Two baselines: a week of average sales, and the textbook `L * mean_daily + z * sd_daily * sqrt(L)` over the last 28 days.

## 4. Results

All numbers are mean ± standard deviation over five seeds. Full per-run output is in `results/`.

### 4.1 Refill forecasting

Models are fitted on bookings before a cutoff and asked for each household's next booking after it. Cutoffs are 60, 120, 180 and 240 days before the end of the data, about 1,400 households each.

Table 1. Next-refill error in days.

| method | MAE | RMSE | within 3 days |
|---|---|---|---|
| Fixed (book median) | 24.11 ± 2.32 | 35.67 ± 2.71 | 0.137 ± 0.020 |
| Same as last gap | 10.97 ± 0.69 | 18.49 ± 1.47 | 0.309 ± 0.025 |
| Gradient boosting (log gap) | 10.45 ± 1.32 | 17.96 ± 2.49 | 0.320 ± 0.028 |
| EWMA (a=0.3) | 9.50 ± 0.91 | 16.46 ± 1.70 | 0.315 ± 0.041 |
| Customer mean gap | 9.30 ± 0.83 | 16.18 ± 1.69 | 0.324 ± 0.044 |
| Pooled lognormal, no season | 8.74 ± 0.98 | 14.53 ± 1.11 | 0.341 ± 0.053 |
| Per-customer lognormal + season | 8.11 ± 0.66 | 14.22 ± 1.47 | 0.380 ± 0.026 |
| Pooled lognormal + season (ours) | 8.05 ± 0.64 | 14.00 ± 1.42 | 0.378 ± 0.026 |

The 80% interval held the real date 78.0% ± 1.6% of the time. For the 7-day booking probability the Brier score is 0.078, against 0.160 for a constant rate (skill 0.51). The calibration curve (`figures/forecast.png`) sits a little below the diagonal between 0.3 and 0.7, so mid-range probabilities are slightly too high.

Most of the gain over "same as last gap" comes from averaging out noise and from the season term. Pooling adds little overall, but it matters where expected: for homes with two or fewer past gaps, MAE is 23.2 days for the full model (22.8 without the season term) against 28.5 for the customer mean. Cold start is still the weakest spot; those households are mostly new and PMUY connections, which are irregular by nature.

Gradient boosting doing worse than a two-parameter model surprised me at first. Its training rows are dominated by long-history households, the target is noisy, and the features do not carry the group structure explicitly. With much more data it would likely catch up. Here the structured model is also the one that gives calibrated intervals for free.

![](figures/forecast.png)

### 4.2 Diversion detection

Table 2. Ranking domestic connections, planted diverters as positives (base rate 4.2%).

| method | average precision | precision@30 | recall@60 |
|---|---|---|---|
| Isolation forest | 0.546 ± 0.060 | 0.620 ± 0.115 | 0.550 ± 0.066 |
| Quota rule (refills/yr) | 0.718 ± 0.044 | 0.880 ± 0.080 | 0.669 ± 0.061 |
| kg/day per member (no peers) | 0.750 ± 0.050 | 0.793 ± 0.114 | 0.713 ± 0.052 |
| Peer z: rate + quota | 0.795 ± 0.037 | 0.913 ± 0.069 | 0.739 ± 0.061 |
| Peer z: burn rate only | 0.866 ± 0.025 | 0.933 ± 0.033 | 0.812 ± 0.063 |
| Peer z: rate + regularity (ours) | 0.925 ± 0.037 | 0.980 ± 0.030 | 0.887 ± 0.048 |

Comparing against peers does most of the work: burn rate alone, scored within the peer group, beats every rule that ignores family size. The quota rule does well at the very top of the list (the worst offenders are far over 12) and then fills up with large honest families. Isolation forest does worst because it treats all unusual homes alike, including very low users and PMUY homes with erratic gaps.

The regularity signal adds about six points of average precision. As noted in section 2, the simulator gives diverters low noise, so this gain is partly built in. Whether real diverters book this regularly is the first thing to check with field data.

![](figures/diversion.png)

### 4.3 Delivery trips

Table 3. 40 days per seed, about 45 drops a day, 24 cylinders per vehicle.

| method | km per day | trips | km saved vs nearest neighbour |
|---|---|---|---|
| Nearest neighbour | 67.01 ± 1.93 | 2.92 ± 0.06 | - |
| Nearest neighbour + 2-opt | 62.78 ± 1.89 | 2.92 ± 0.06 | 6.29% ± 0.35 |
| Clarke-Wright | 54.10 ± 1.22 | 2.94 ± 0.07 | 18.72% ± 0.68 |
| Clarke-Wright + 2-opt (ours) | 53.65 ± 1.22 | 2.94 ± 0.07 | 19.40% ± 0.63 |

Nearly all of the saving comes from how drops are grouped into trips, not the order inside a trip. Greedy trips end with long runs to whatever is left over. At around 13 km saved a day, the saving is worth a few hundred rupees of fuel per week for a small agency, plus time. The 1.35 road factor is a guess; with real road distances the ranking is unlikely to change but the percentages will.

### 4.4 Stock

Table 4. 14.2 kg cylinders, 2-day lead time, 95% service target, review every other day over 240 days.

| method | stock-out rate | average reorder point | unused buffer |
|---|---|---|---|
| 1 week of average sales | 0.000 ± 0.000 | 227.43 ± 4.41 | 162.42 ± 3.21 |
| 28-day mean + normal safety stock | 0.068 ± 0.007 | 78.28 ± 1.40 | 13.56 ± 0.31 |
| Refill-forecast ROP (ours) | 0.015 ± 0.011 | 81.07 ± 2.08 | 16.09 ± 1.14 |

The week-of-sales rule never runs out but ties up about three times the stock needed. The moving average misses its own 5% target because it reacts late to the winter rise. The forecast-based point holds about three more cylinders and runs out a quarter as often. It overshoots the target (1.5% against 5%), mostly because the independence assumption overstates the variance a little; a calibration factor on `sd` would bring it closer.

## 5. What is in the app

| Page | Uses |
|---|---|
| Dashboard | bookings per day with the expected count for the next 14 days (renewal equation over the refill model), and homes likely to run out in 3 days |
| Customers | next-refill estimate with 80% interval, and diversion flags with reasons |
| Delivery trips | Clarke-Wright + 2-opt, compared live with nearest neighbour |
| Stock | reorder point per cylinder size from the refill model |
| Insights | the hold-out test from 4.1 and the ranking from 4.2, recomputed on the live data |

## 6. Limitations

- The data is simulated. The forecasting results depend mostly on the noise levels, which are plausible but not measured. The diversion results depend on the planted behaviour, as discussed.
- Booking gaps are treated as consumption. In practice gaps also stretch when a family travels, and a double-cylinder home may book late because it has a spare.
- Customers who stop booking (moved, switched to PNG) are dropped from the forecast test rather than handled as censored. A survival model would treat them properly.
- Routes ignore time windows, one-way streets and the hills on the Darjeeling side.
- The login is a front-end demo. A real deployment needs a server, audit logs, and must not store Aadhaar or bank details in the browser.

## 7. Reproducing

```bash
npm install
npm run export-data               # writes research/data/seed_1..5
pip install -r research/requirements.txt
python research/run_all.py        # about a minute; rewrites results/ and figures/
```

## References

- Clarke, G. and Wright, J. W. (1964). Scheduling of vehicles from a central depot to a number of delivery points. Operations Research 12(4), 568-581.
- Croes, G. A. (1958). A method for solving traveling-salesman problems. Operations Research 6(6), 791-812.
- Efron, B. and Morris, C. (1975). Data analysis using Stein's estimator and its generalizations. Journal of the American Statistical Association 70(350), 311-319.
- Liu, F. T., Ting, K. M. and Zhou, Z.-H. (2008). Isolation forest. Proceedings of the 8th IEEE International Conference on Data Mining, 413-422.
