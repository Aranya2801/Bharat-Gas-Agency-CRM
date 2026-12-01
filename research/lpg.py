"""Shared code for the experiments.

The forecaster, diversion score and route planners here are Python ports of
src/lib/*.ts. Keeping both in step is a bit of a chore but it means every
number in paper.md comes from the same method the app uses.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import norm

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
RESULTS = ROOT / "results"
FIGS = ROOT / "figures"
KG = {"14.2": 14.2, "19": 19.0, "5": 5.0}


# ---------------------------------------------------------------- data

def load(seed: int):
    d = DATA / f"seed_{seed}"
    if not d.exists():
        raise SystemExit(f"{d} missing. Run `npm run export-data` from the repo root first.")
    cust = pd.read_csv(d / "customers.csv", dtype={"cylinder": str, "consumerNo": str, "phone": str})
    book = pd.read_csv(d / "bookings.csv", dtype={"cylinder": str}, parse_dates=["bookedOn", "deliveredOn"])
    truth = set(pd.read_csv(d / "diverters.csv")["customerId"])
    cust["dbc"] = cust["dbc"].astype(str).eq("true")
    book = book[book.status != "cancelled"].copy()
    book["kg"] = book["cylinder"].map(KG) * book["qty"]
    book = book.sort_values(["customerId", "bookedOn"]).reset_index(drop=True)
    return cust, book, truth


def group_key(c: pd.DataFrame) -> pd.Series:
    size = np.where(c.members <= 2, "s", np.where(c.members <= 4, "m", "l"))
    key = c.scheme + "-" + size
    return key.where(c.category != "commercial", "commercial")


def intervals(book: pd.DataFrame) -> pd.DataFrame:
    """One row per gap between consecutive bookings of the same customer."""
    b = book[["customerId", "bookedOn", "kg"]].copy()
    b["next"] = b.groupby("customerId")["bookedOn"].shift(-1)
    b = b.dropna(subset=["next"])
    b["days"] = (b["next"] - b["bookedOn"]).dt.days
    b = b[b.days >= 3]
    b["month"] = b.bookedOn.dt.month - 1
    b["y"] = np.log(b.days / b.kg)
    return b


# ---------------------------------------------------------------- forecaster

@dataclass
class Forecaster:
    sigma2: float
    month_effect: np.ndarray
    table: pd.DataFrame  # customerId -> last, kg, theta, post_var, n

    def params(self, month_of_last: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        mu = self.table.theta.values + self.month_effect[month_of_last] + np.log(self.table.kg.values)
        sigma = np.sqrt(self.sigma2 + self.table.post_var.values)
        return mu, sigma


def fit_forecaster(cust: pd.DataFrame, book: pd.DataFrame, asof: pd.Timestamp, seasonal=True, pooling=True) -> Forecaster:
    b = book[book.bookedOn <= asof]
    iv = intervals(b)

    me = np.zeros(12)
    if seasonal:
        cnt = iv.groupby("customerId").y.transform("size")
        dev = (iv.y - iv.groupby("customerId").y.transform("mean"))[cnt >= 3]
        g = dev.groupby(iv.month[cnt >= 3]).agg(["mean", "size"])
        for m, row in g.iterrows():
            if row["size"] > 20:
                me[int(m)] = row["mean"]
        me = 0.25 * np.roll(me, 1) + 0.5 * me + 0.25 * np.roll(me, -1)
        me -= me.mean()

    iv = iv.assign(yd=iv.y - me[iv.month.values])
    per = iv.groupby("customerId").yd.agg(["mean", "var", "size"])
    multi = per[per["size"] >= 2]
    sigma2 = float((multi["var"] * (multi["size"] - 1)).sum() / (multi["size"] - 1).sum()) if len(multi) else 0.05

    c = cust.set_index("id")
    per["g"] = group_key(c.loc[per.index].reset_index()).values
    groups = {}
    for g, df in per.groupby("g"):
        tau2 = max(0.01, df["mean"].var() - sigma2 / df["size"].mean()) if len(df) > 2 else 0.1
        groups[g] = (df["mean"].mean(), tau2)
    glob = (per["mean"].median() if len(per) else np.log(35 / 14.2), 0.1)

    last = b.groupby("customerId").tail(1).set_index("customerId")
    t = pd.DataFrame(index=c.index)
    t["last"] = last.bookedOn.reindex(t.index).fillna(pd.to_datetime(c.joinedOn))
    t["kg"] = last.kg.reindex(t.index).fillna(c.cylinder.map(KG))
    gk = group_key(c.reset_index()).values
    t["mu0"] = [groups.get(g, glob)[0] for g in gk]
    t["tau2"] = [groups.get(g, glob)[1] for g in gk]
    t["n"] = per["size"].reindex(t.index).fillna(0).values
    ybar = per["mean"].reindex(t.index).fillna(0).values
    n = t.n.values
    if pooling:
        prec = n / sigma2 + 1 / t.tau2.values
        t["theta"] = (n * ybar / sigma2 + t.mu0.values / t.tau2.values) / prec
        t["post_var"] = 1 / prec
    else:
        t["theta"] = np.where(n > 0, ybar, t.mu0.values)
        t["post_var"] = np.where(n > 0, sigma2 / np.maximum(n, 1), t.tau2.values)
    return Forecaster(sigma2, me, t)


def due_prob(f: Forecaster, today: pd.Timestamp, h: int) -> pd.Series:
    """P(book within h days | no booking for e days), vectorised over customers."""
    mu, sigma = f.params(f.table["last"].dt.month.values - 1)
    e = np.maximum(0, (today - f.table["last"]).dt.days.values)
    F = lambda x: norm.cdf((np.log(np.maximum(x, 1e-9)) - mu) / sigma)
    Fe, Feh = F(e + 0.5), F(e + h + 0.5)
    p = np.where(1 - Fe < 1e-6, 1.0, (Feh - Fe) / np.maximum(1 - Fe, 1e-12))
    return pd.Series(np.clip(p, 0, 1), index=f.table.index)


# ---------------------------------------------------------------- diversion

def diversion_features(cust: pd.DataFrame, book: pd.DataFrame, asof: pd.Timestamp, window=365) -> pd.DataFrame:
    b = book[(book.bookedOn > asof - pd.Timedelta(days=window)) & (book.bookedOn <= asof)]
    dom = cust[cust.category == "domestic"].set_index("id")
    b = b[b.customerId.isin(dom.index)]
    rows = []
    for cid, g in b.groupby("customerId"):
        if len(g) < 4:
            continue
        span = (g.bookedOn.iloc[-1] - g.bookedOn.iloc[0]).days
        if span < 30:
            continue
        gaps = g.bookedOn.diff().dt.days.dropna()
        gaps = gaps[gaps >= 3]
        rows.append((cid, len(g), g.kg.iloc[:-1].sum() / span, gaps.std(ddof=0) / gaps.mean()))
    f = pd.DataFrame(rows, columns=["customerId", "refills", "kg_per_day", "cv"]).set_index("customerId")
    f["members"] = dom.members.reindex(f.index)
    f["group"] = group_key(dom.loc[f.index].reset_index()).values
    return f


def robust_z(x: pd.Series) -> pd.Series:
    mad = 1.4826 * (x - x.median()).abs().median()
    return (x - x.median()) / max(mad, 0.05)


def diversion_scores(f: pd.DataFrame, w_regular=0.5, w_quota=0.0, quota=12) -> pd.DataFrame:
    f = f.copy()
    f["z_rate"] = f.groupby("group").kg_per_day.transform(lambda s: robust_z(np.log(s)))
    f["z_reg"] = -f.groupby("group").cv.transform(lambda s: robust_z(np.log(s + 0.01)))
    f["over_quota"] = np.maximum(0, f.refills - quota)
    f["score"] = f.z_rate + w_regular * f.z_reg.clip(lower=0) + w_quota * f.over_quota
    return f.sort_values("score", ascending=False)


# ---------------------------------------------------------------- routing

CIRCUITY = 1.35


def haversine(a, b):
    lat1, lng1, lat2, lng2 = map(np.radians, (a[..., 0], a[..., 1], b[..., 0], b[..., 1]))
    h = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lng2 - lng1) / 2) ** 2
    return 2 * 6371 * np.arcsin(np.sqrt(h))


def dist_matrix(pts: np.ndarray) -> np.ndarray:
    return CIRCUITY * haversine(pts[:, None, :], pts[None, :, :])


def route_len(D, r):
    if not r:
        return 0.0
    return D[0, r[0]] + sum(D[r[i - 1], r[i]] for i in range(1, len(r))) + D[r[-1], 0]


def nearest_neighbour(D, dem, cap):
    left = set(range(1, len(D)))
    routes = []
    while left:
        r, load, at = [], 0, 0
        while True:
            cand = [j for j in left if load + dem[j] <= cap]
            if not cand:
                break
            j = min(cand, key=lambda j: D[at, j])
            r.append(j); left.discard(j); load += dem[j]; at = j
        if not r:
            j = left.pop(); r = [j]
        routes.append(r)
    return routes


def clarke_wright(D, dem, cap):
    n = len(D) - 1
    routes = {i: [i] for i in range(1, n + 1)}
    of = {i: i for i in range(1, n + 1)}
    load = {i: dem[i] for i in range(1, n + 1)}
    sav = sorted(((D[0, i] + D[0, j] - D[i, j], i, j) for i in range(1, n + 1) for j in range(i + 1, n + 1)), reverse=True)
    for s, i, j in sav:
        if s <= 0:
            break
        ri, rj = of[i], of[j]
        if ri == rj or load[ri] + load[rj] > cap:
            continue
        A, B = routes[ri], routes[rj]
        if A[-1] == i and B[0] == j: m = A + B
        elif B[-1] == j and A[0] == i: m = B + A
        elif A[-1] == i and B[-1] == j: m = A + B[::-1]
        elif A[0] == i and B[0] == j: m = A[::-1] + B
        else: continue
        routes[ri] = m; load[ri] += load[rj]; del routes[rj]; del load[rj]
        for k in B: of[k] = ri
    return list(routes.values())


def two_opt(D, r):
    p = [0] + r + [0]
    improved = True
    while improved:
        improved = False
        for i in range(1, len(p) - 2):
            for k in range(i + 1, len(p) - 1):
                if D[p[i - 1], p[k]] + D[p[i], p[k + 1]] - D[p[i - 1], p[i]] - D[p[k], p[k + 1]] < -1e-9:
                    p[i:k + 1] = p[i:k + 1][::-1]
                    improved = True
    return p[1:-1]
