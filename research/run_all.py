"""Runs every experiment in the paper and writes results/ and figures/.

    npm run export-data          # once, writes research/data/seed_*/
    python research/run_all.py   # ~3-4 minutes on a laptop

Each experiment runs on five independently simulated books (seeds 1-5).
Tables report mean and standard deviation across seeds.
"""
from __future__ import annotations

import sys
import time

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.stats import norm
from sklearn.ensemble import HistGradientBoostingRegressor, IsolationForest
from sklearn.metrics import average_precision_score

from lpg import (FIGS, KG, RESULTS, clarke_wright, dist_matrix, diversion_features, diversion_scores,
                 due_prob, fit_forecaster, intervals, load, nearest_neighbour, route_len, two_opt)

SEEDS = [1, 2, 3, 4, 5]
ASOF = pd.Timestamp("2026-11-30")
DEPOT = (26.7213, 88.4227)
plt.rcParams.update({"font.size": 9, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 130})


def summarise(df: pd.DataFrame, by: str, cols: list[str]) -> pd.DataFrame:
    g = df.groupby(by, sort=False)[cols]
    m, s = g.mean(), g.std()
    out = m.copy().astype(object)
    for c in cols:
        out[c] = [f"{a:.3f} ± {b:.3f}" if abs(a) < 1.5 else f"{a:.2f} ± {b:.2f}" for a, b in zip(m[c], s[c])]
    return out


def to_md(df: pd.DataFrame) -> str:
    df = df.reset_index()
    head = "| " + " | ".join(df.columns) + " |\n|" + "---|" * len(df.columns) + "\n"
    return head + "\n".join("| " + " | ".join(str(v) for v in r) + " |" for r in df.values) + "\n"


# ============================================================ 1. refill forecasting

def gbm_features(cust, book, upto):
    """Features for each interval using only history before its start."""
    b = book[book.bookedOn < upto].copy()
    b["gap"] = b.groupby("customerId").bookedOn.diff().dt.days
    b.loc[b.gap < 3, "gap"] = np.nan
    g = b.groupby("customerId").gap
    b["last_gap"] = b.gap
    b["mean_gap"] = g.transform(lambda s: s.expanding().mean())
    b["std_gap"] = g.transform(lambda s: s.expanding().std())
    b["n_prev"] = g.transform(lambda s: s.notna().cumsum())
    b["target_next"] = b.groupby("customerId").bookedOn.shift(-1)
    c = cust.set_index("id")
    b["members"] = c.members.reindex(b.customerId).values
    b["pmuy"] = (c.scheme.reindex(b.customerId) == "pmuy").values.astype(int)
    b["commercial"] = (c.category.reindex(b.customerId) == "commercial").values.astype(int)
    b["dbc"] = c.dbc.reindex(b.customerId).values.astype(int)
    b["month"] = b.bookedOn.dt.month
    return b


FEATS = ["last_gap", "mean_gap", "std_gap", "n_prev", "members", "pmuy", "commercial", "dbc", "month", "kg"]


def exp_forecast():
    rows, buckets, calib = [], [], []
    for seed in SEEDS:
        cust, book, _ = load(seed)
        for back in (240, 180, 120, 60):
            cut = ASOF - pd.Timedelta(days=back)
            train = book[book.bookedOn < cut]
            last = train.groupby("customerId").tail(1).set_index("customerId")
            nxt = book[book.bookedOn >= cut].groupby("customerId").head(1).set_index("customerId")
            test = last.join(nxt[["bookedOn"]].rename(columns={"bookedOn": "next"}), how="inner")
            test["actual"] = (test.next - test.bookedOn).dt.days
            test = test[test.actual <= 240]

            iv = intervals(train)
            hist = iv.groupby("customerId").days
            med = iv.days.median()
            n_hist = hist.size().reindex(test.index).fillna(0)
            preds = {
                "Fixed (book median)": pd.Series(med, index=test.index),
                "Same as last gap": hist.last().reindex(test.index).fillna(med),
                "Customer mean gap": hist.mean().reindex(test.index).fillna(med),
                "EWMA (a=0.3)": hist.apply(lambda s: s.ewm(alpha=0.3).mean().iloc[-1]).reindex(test.index).fillna(med),
            }
            asof = cut - pd.Timedelta(days=1)
            for name, kw in [("Pooled lognormal, no season", dict(seasonal=False)),
                             ("Per-customer lognormal + season", dict(pooling=False)),
                             ("Pooled lognormal + season (ours)", {})]:
                f = fit_forecaster(cust, book, asof, **kw)
                mu, sig = f.params(f.table["last"].dt.month.values - 1)
                mu = pd.Series(mu, index=f.table.index).reindex(test.index)
                sig = pd.Series(sig, index=f.table.index).reindex(test.index)
                preds[name] = np.exp(mu)
                if "ours" in name:
                    z = norm.ppf(0.9)
                    cov = ((test.actual >= np.exp(mu - z * sig)) & (test.actual <= np.exp(mu + z * sig))).mean()
                    # calibration of the 7-day due probability
                    p7 = due_prob(f, cut - pd.Timedelta(days=1), 7).reindex(test.index)
                    elapsed = (cut - pd.Timedelta(days=1) - test.bookedOn).dt.days
                    hit = (test.actual - elapsed <= 7).astype(int)
                    calib.append(pd.DataFrame({"p": p7.values, "y": hit.values}))

            # gradient boosting on log gap, trained on all earlier intervals
            fb = gbm_features(cust, book, cut)
            fb["kg"] = fb.kg
            tr = fb.dropna(subset=["target_next"]).copy()
            tr = tr[tr.target_next < cut]
            tr["y"] = np.log((tr.target_next - tr.bookedOn).dt.days.clip(lower=3))
            gbm = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, random_state=seed)
            gbm.fit(tr[FEATS], tr.y)
            xt = fb.groupby("customerId").tail(1).set_index("customerId").reindex(test.index)
            preds["Gradient boosting (log gap)"] = pd.Series(np.exp(gbm.predict(xt[FEATS])), index=test.index)

            for name, p in preds.items():
                err = (p - test.actual).abs()
                rows.append(dict(seed=seed, cutoff=back, method=name, MAE=err.mean(), RMSE=np.sqrt((err ** 2).mean()),
                                 within_3d=(err <= 3).mean(), coverage_80=cov if "ours" in name else np.nan, n=len(test)))
                b = pd.cut(n_hist, [-1, 2, 9, 1000], labels=["0-2 gaps", "3-9 gaps", "10+ gaps"])
                for lab, e in err.groupby(b, observed=True):
                    buckets.append(dict(seed=seed, method=name, history=str(lab), MAE=e.mean(), n=len(e)))

    res = pd.DataFrame(rows)
    res.to_csv(RESULTS / "forecast_runs.csv", index=False)
    order = res.groupby("method", sort=False).MAE.mean().sort_values(ascending=False).index
    tab = summarise(res, "method", ["MAE", "RMSE", "within_3d"]).loc[order]
    tab["n (avg)"] = res.groupby("method").n.mean().round(0).astype(int).loc[order]
    cov = res.dropna(subset=["coverage_80"]).coverage_80
    note = f"\n80% interval coverage (ours): {cov.mean():.3f} ± {cov.std():.3f}\n"

    bk = pd.DataFrame(buckets).groupby(["method", "history"]).MAE.mean().unstack()[["0-2 gaps", "3-9 gaps", "10+ gaps"]].loc[order]
    (RESULTS / "forecast.md").write_text(to_md(tab) + note + "\nMAE (days) by length of history\n\n" + to_md(bk.round(2)))

    c = pd.concat(calib)
    c["bin"] = pd.cut(c.p, np.linspace(0, 1, 11), include_lowest=True)
    rel = c.groupby("bin", observed=True).agg(p=("p", "mean"), y=("y", "mean"), n=("y", "size"))
    brier = ((c.p - c.y) ** 2).mean()
    base = ((c.y.mean() - c.y) ** 2).mean()
    (RESULTS / "forecast.md").open("a").write(f"\n7-day due probability: Brier {brier:.4f} vs {base:.4f} for a constant rate (skill {1 - brier / base:.3f})\n")

    fig, ax = plt.subplots(1, 2, figsize=(8, 3.2))
    sub = bk.drop(index=[m for m in bk.index if m.startswith("Fixed")])
    sub.T.plot(ax=ax[0], marker="o")
    ax[0].set_ylabel("MAE (days)"); ax[0].set_xlabel("history available"); ax[0].legend(fontsize=6.5, frameon=False)
    ax[0].set_title("Error vs history length")
    ax[1].plot([0, 1], [0, 1], ls="--", c="grey", lw=0.8)
    ax[1].plot(rel.p, rel.y, marker="o", c="#ea580c")
    ax[1].set_xlabel("predicted P(book within 7 days)"); ax[1].set_ylabel("observed share"); ax[1].set_title("Calibration")
    fig.tight_layout(); fig.savefig(FIGS / "forecast.png"); plt.close(fig)

    # season curve from the most recent fit
    cust, book, _ = load(1)
    f = fit_forecaster(cust, book, ASOF)
    fig, ax = plt.subplots(figsize=(4.5, 2.6))
    pct = (np.exp(f.month_effect) - 1) * 100
    ax.bar(range(12), pct, color=["#0284c7" if v < 0 else "#ea580c" for v in pct])
    ax.set_xticks(range(12), list("JFMAMJJASOND")); ax.set_ylabel("gap length vs average (%)")
    ax.set_title("Estimated month effect"); fig.tight_layout(); fig.savefig(FIGS / "season.png"); plt.close(fig)
    return tab


# ============================================================ 2. diversion

def exp_diversion():
    rows, curves = [], {}
    for seed in SEEDS:
        cust, book, truth = load(seed)
        f = diversion_features(cust, book, ASOF)
        y = f.index.isin(truth).astype(int)
        scores = {
            "Quota rule (refills/yr)": f.refills + 1e-3 * f.kg_per_day,
            "kg/day per member (no peers)": f.kg_per_day / f.members,
            "Isolation forest": None,
            "Peer z: burn rate only": diversion_scores(f, w_regular=0).score.reindex(f.index),
            "Peer z: rate + quota": diversion_scores(f, w_regular=0, w_quota=0.5).score.reindex(f.index),
            "Peer z: rate + regularity (ours)": diversion_scores(f).score.reindex(f.index),
        }
        X = np.c_[np.log(f.kg_per_day), np.log(f.members), np.log(f.cv + 0.01), f.refills]
        iso = IsolationForest(n_estimators=300, random_state=seed).fit(X)
        scores["Isolation forest"] = pd.Series(-iso.score_samples(X), index=f.index)
        for name, s in scores.items():
            order = np.argsort(-s.values)
            hits = y[order]
            rows.append(dict(seed=seed, method=name, AP=average_precision_score(y, s.values),
                             P_at_30=hits[:30].mean(), R_at_60=hits[:60].sum() / y.sum(), base_rate=y.mean()))
            if seed == 1:
                curves[name] = np.cumsum(hits[:150]) / y.sum()
    res = pd.DataFrame(rows)
    res.to_csv(RESULTS / "diversion.csv", index=False)
    order = res.groupby("method", sort=False).AP.mean().sort_values().index
    tab = summarise(res, "method", ["AP", "P_at_30", "R_at_60"]).loc[order]
    (RESULTS / "diversion.md").write_text(to_md(tab) + f"\nBase rate of diverters among scored homes: {res.base_rate.mean():.3f}\n")

    fig, ax = plt.subplots(figsize=(4.8, 3))
    for name in order:
        ax.plot(np.arange(1, 151), curves[name], label=name, lw=1.6 if "ours" in name else 1)
    ax.set_xlabel("homes visited (ranked)"); ax.set_ylabel("share of diverters found"); ax.legend(fontsize=6.5, frameon=False)
    ax.set_title("Field-visit yield, seed 1"); fig.tight_layout(); fig.savefig(FIGS / "diversion.png"); plt.close(fig)
    return tab


# ============================================================ 3. routing

def exp_routing(days=40, cap=24):
    rows = []
    for seed in SEEDS:
        cust, book, _ = load(seed)
        c = cust.set_index("id")
        for d in pd.date_range(ASOF - pd.Timedelta(days=days - 1), ASOF):
            b = book[book.bookedOn == d]
            if len(b) < 5:
                continue
            pts = np.r_[[DEPOT], c.loc[b.customerId, ["lat", "lng"]].values]
            dem = np.r_[0, b.qty.values]
            D = dist_matrix(pts)
            nn = nearest_neighbour(D, dem, cap)
            cw = clarke_wright(D, dem, cap)
            plans = {
                "Nearest neighbour": nn,
                "Nearest neighbour + 2-opt": [two_opt(D, r) for r in nn],
                "Clarke-Wright": cw,
                "Clarke-Wright + 2-opt (ours)": [two_opt(D, r) for r in cw],
            }
            base = sum(route_len(D, r) for r in nn)
            for name, rs in plans.items():
                km = sum(route_len(D, r) for r in rs)
                rows.append(dict(seed=seed, day=d, method=name, km=km, trips=len(rs), saving_pct=100 * (base - km) / base, stops=len(b)))
    res = pd.DataFrame(rows)
    res.to_csv(RESULTS / "routing.csv", index=False)
    per = res.groupby(["seed", "method"], sort=False)[["km", "trips", "saving_pct"]].mean().reset_index()
    tab = summarise(per, "method", ["km", "trips", "saving_pct"])
    tab["stops/day"] = round(res.stops.mean(), 1)
    (RESULTS / "routing.md").write_text(to_md(tab) + f"\nDays: {res.day.nunique()} per seed, vehicle capacity {cap} cylinders.\n")

    fig, ax = plt.subplots(figsize=(4.5, 2.6))
    for name, g in res.groupby("method", sort=False):
        ax.hist(g.saving_pct, bins=25, alpha=0.55, label=name) if name != "Nearest neighbour" else None
    ax.set_xlabel("km saved vs nearest neighbour (%)"); ax.set_ylabel("days"); ax.legend(fontsize=6.5, frameon=False)
    fig.tight_layout(); fig.savefig(FIGS / "routing.png"); plt.close(fig)
    return tab


# ============================================================ 4. stock policy

def exp_stock(L=2, service=0.95, step=2, span=240):
    z = norm.ppf(service)
    rows = []
    for seed in SEEDS:
        cust, book, _ = load(seed)
        dom = book[book.cylinder == "14.2"]
        daily = dom.groupby("bookedOn").qty.sum()
        cyl = cust.set_index("id").cylinder
        joined = pd.to_datetime(cust.set_index("id").joinedOn)
        for t in pd.date_range(ASOF - pd.Timedelta(days=span), ASOF - pd.Timedelta(days=L), freq=f"{step}D"):
            actual = dom[(dom.bookedOn > t) & (dom.bookedOn <= t + pd.Timedelta(days=L))].qty.sum()
            # baseline: last 28 days' average, normal safety stock
            hist = daily.reindex(pd.date_range(t - pd.Timedelta(days=27), t), fill_value=0)
            rop_ma = L * hist.mean() + z * hist.std() * np.sqrt(L)
            # rule of thumb many agencies use: a week of average sales
            rop_week = 7 * hist.mean()
            f = fit_forecaster(cust, book, t)
            p = due_prob(f, t, L)
            # only connections that existed at time t, and only 14.2 kg ones
            p = p[(cyl.reindex(p.index) == "14.2") & (joined.reindex(p.index) <= t)]
            m, v = p.sum(), (p * (1 - p)).sum()
            rop_ours = m + z * np.sqrt(v)
            for name, rop in [("1 week of average sales", rop_week), ("28-day mean + normal safety stock", rop_ma), ("Refill-forecast ROP (ours)", rop_ours)]:
                rows.append(dict(seed=seed, t=t, method=name, rop=rop, actual=actual, stockout=int(actual > rop), spare=max(0.0, rop - actual)))
    res = pd.DataFrame(rows)
    res.to_csv(RESULTS / "stock.csv", index=False)
    per = res.groupby(["seed", "method"], sort=False).agg(stockout_rate=("stockout", "mean"), avg_reorder_point=("rop", "mean"), unused_buffer=("spare", "mean")).reset_index()
    tab = summarise(per, "method", ["stockout_rate", "avg_reorder_point", "unused_buffer"])
    (RESULTS / "stock.md").write_text(to_md(tab) + f"\nLead time {L} days, target service {service:.0%}, 14.2 kg only, {res.t.nunique()} review dates per seed.\n")
    return tab


if __name__ == "__main__":
    RESULTS.mkdir(exist_ok=True)
    FIGS.mkdir(exist_ok=True)
    which = sys.argv[1:] or ["forecast", "diversion", "routing", "stock"]
    for name in which:
        t0 = time.time()
        tab = globals()[f"exp_{name}"]()
        print(f"\n== {name} ({time.time() - t0:.0f}s)\n{tab.to_string()}")
