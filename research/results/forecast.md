| method | MAE | RMSE | within_3d | n (avg) |
|---|---|---|---|---|
| Fixed (book median) | 24.11 ± 2.32 | 35.67 ± 2.71 | 0.137 ± 0.020 | 1416 |
| Same as last gap | 10.97 ± 0.69 | 18.49 ± 1.47 | 0.309 ± 0.025 | 1416 |
| Gradient boosting (log gap) | 10.45 ± 1.32 | 17.96 ± 2.49 | 0.320 ± 0.028 | 1416 |
| EWMA (a=0.3) | 9.50 ± 0.91 | 16.46 ± 1.70 | 0.315 ± 0.041 | 1416 |
| Customer mean gap | 9.30 ± 0.83 | 16.18 ± 1.69 | 0.324 ± 0.044 | 1416 |
| Pooled lognormal, no season | 8.74 ± 0.98 | 14.53 ± 1.11 | 0.341 ± 0.053 | 1416 |
| Per-customer lognormal + season | 8.11 ± 0.66 | 14.22 ± 1.47 | 0.380 ± 0.026 | 1416 |
| Pooled lognormal + season (ours) | 8.05 ± 0.64 | 14.00 ± 1.42 | 0.378 ± 0.026 | 1416 |

80% interval coverage (ours): 0.780 ± 0.016

MAE (days) by length of history

| method | 0-2 gaps | 3-9 gaps | 10+ gaps |
|---|---|---|---|
| Fixed (book median) | 66.56 | 31.67 | 8.66 |
| Same as last gap | 30.93 | 12.68 | 5.63 |
| Gradient boosting (log gap) | 30.72 | 12.82 | 3.96 |
| EWMA (a=0.3) | 28.48 | 10.79 | 4.81 |
| Customer mean gap | 28.49 | 10.46 | 4.66 |
| Pooled lognormal, no season | 22.78 | 10.73 | 3.98 |
| Per-customer lognormal + season | 23.96 | 9.7 | 3.43 |
| Pooled lognormal + season (ours) | 23.16 | 9.69 | 3.42 |

7-day due probability: Brier 0.0784 vs 0.1597 for a constant rate (skill 0.509)
