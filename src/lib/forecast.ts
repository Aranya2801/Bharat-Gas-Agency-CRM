// Refill forecasting.
//
// For each household we model "days per kg" between consecutive bookings
// (interval / kg delivered in the earlier booking). Working per kg lets
// commercial customers who take 1-4 cylinders at a time share the same model.
//
// log(days per kg) for customer i ~ N(theta_i + s_month, sigma^2)
// theta_i ~ N(mu_g, tau_g^2), g = peer group (category, scheme, family size)
//
// sigma, mu_g, tau_g and the month effects are estimated from the whole book
// (empirical Bayes). A household with two bookings gets pulled hard towards its
// peer group; one with twenty is mostly left alone. This is the part that
// beats "same as last time", which is what most agencies use in practice.

import type { Booking, Customer, CylinderType } from '@/types';
import { addDays, diffDays, monthOf } from './dates';
import { lognormCdf, mean, median, normInv, variance } from './stats';

const KG: Record<CylinderType, number> = { '14.2': 14.2, '19': 19, '5': 5 };

export interface Interval {
  start: string;
  days: number;
  kg: number;
}

export interface Forecast {
  customerId: string;
  lastBooking: string;
  /** number of intervals the estimate is based on */
  n: number;
  /** parameters of log(interval in days) for the next refill */
  mu: number;
  sigma: number;
  expected: string;
  lo80: string;
  hi80: string;
}

export interface ForecastModel {
  sigma2: number;
  groups: Record<string, { mu: number; tau2: number; n: number }>;
  monthEffect: number[];
  forecasts: Map<string, Forecast>;
}

export function groupKey(c: Customer): string {
  if (c.category === 'commercial') return 'commercial';
  const size = c.members <= 2 ? 's' : c.members <= 4 ? 'm' : 'l';
  return `${c.scheme}-${size}`;
}

/** Consecutive non-cancelled bookings per customer, in date order. */
export function bookingsByCustomer(bookings: Booking[], before?: string): Map<string, Booking[]> {
  const m = new Map<string, Booking[]>();
  for (const b of bookings) {
    if (b.status === 'cancelled') continue;
    if (before && b.bookedOn >= before) continue;
    const arr = m.get(b.customerId);
    if (arr) arr.push(b);
    else m.set(b.customerId, [b]);
  }
  for (const arr of m.values()) arr.sort((a, b) => (a.bookedOn < b.bookedOn ? -1 : 1));
  return m;
}

export function intervalsOf(bs: Booking[]): Interval[] {
  const out: Interval[] = [];
  for (let i = 1; i < bs.length; i++) {
    const days = diffDays(bs[i].bookedOn, bs[i - 1].bookedOn);
    // a re-booking within a few days is almost always a cancelled/duplicate order
    if (days < 3) continue;
    out.push({ start: bs[i - 1].bookedOn, days, kg: KG[bs[i - 1].cylinder] * bs[i - 1].qty });
  }
  return out;
}

export interface FitOptions {
  /** fit month-of-year effects (off = ablation) */
  seasonal?: boolean;
  /** shrink towards peer group (off = plain per-customer mean) */
  pooling?: boolean;
}

export function fitForecaster(customers: Customer[], bookings: Booking[], asOf: string, opts: FitOptions = {}): ForecastModel {
  const seasonal = opts.seasonal ?? true;
  const pooling = opts.pooling ?? true;
  const byCust = bookingsByCustomer(bookings, addDays(asOf, 1));

  // log days-per-kg for every interval, grouped by customer
  const logs = new Map<string, { y: number; m: number }[]>();
  for (const [cid, bs] of byCust) {
    const iv = intervalsOf(bs);
    if (iv.length) logs.set(cid, iv.map((x) => ({ y: Math.log(x.days / x.kg), m: monthOf(x.start) })));
  }

  // month effects: average deviation from each customer's own mean
  const monthEffect = new Array(12).fill(0);
  if (seasonal) {
    const sums = new Array(12).fill(0);
    const cnt = new Array(12).fill(0);
    for (const arr of logs.values()) {
      if (arr.length < 3) continue;
      const mu = mean(arr.map((a) => a.y));
      for (const a of arr) {
        sums[a.m] += a.y - mu;
        cnt[a.m]++;
      }
    }
    for (let m = 0; m < 12; m++) monthEffect[m] = cnt[m] > 20 ? sums[m] / cnt[m] : 0;
    // smooth with neighbours, intervals straddle month boundaries anyway
    const raw = [...monthEffect];
    for (let m = 0; m < 12; m++) monthEffect[m] = 0.25 * raw[(m + 11) % 12] + 0.5 * raw[m] + 0.25 * raw[(m + 1) % 12];
    const c = mean(monthEffect);
    for (let m = 0; m < 12; m++) monthEffect[m] -= c;
  }

  const deseason = (arr: { y: number; m: number }[]) => arr.map((a) => a.y - monthEffect[a.m]);

  // pooled within-customer variance
  let ss = 0;
  let dof = 0;
  for (const arr of logs.values()) {
    if (arr.length < 2) continue;
    const ys = deseason(arr);
    ss += variance(ys) * (ys.length - 1);
    dof += ys.length - 1;
  }
  const sigma2 = dof > 0 ? ss / dof : 0.05;

  // peer group priors (method of moments for tau^2)
  const cmap = new Map(customers.map((c) => [c.id, c]));
  const perGroup: Record<string, { means: number[]; ns: number[] }> = {};
  for (const [cid, arr] of logs) {
    const c = cmap.get(cid);
    if (!c) continue;
    const g = groupKey(c);
    (perGroup[g] ??= { means: [], ns: [] }).means.push(mean(deseason(arr)));
    perGroup[g].ns.push(arr.length);
  }
  const allMeans = Object.values(perGroup).flatMap((g) => g.means);
  const globalMu = allMeans.length ? median(allMeans) : Math.log(35 / 14.2);
  const groups: ForecastModel['groups'] = {};
  for (const [g, { means, ns }] of Object.entries(perGroup)) {
    const mu = mean(means);
    const nbar = mean(ns);
    const tau2 = means.length > 2 ? Math.max(0.01, variance(means) - sigma2 / nbar) : 0.1;
    groups[g] = { mu, tau2, n: means.length };
  }

  const z80 = normInv(0.9);
  const forecasts = new Map<string, Forecast>();
  for (const c of customers) {
    const bs = byCust.get(c.id);
    const last = bs?.[bs.length - 1];
    const lastDate = last?.bookedOn ?? c.joinedOn;
    const kg = last ? KG[last.cylinder] * last.qty : KG[c.cylinder];
    const prior = groups[groupKey(c)] ?? { mu: globalMu, tau2: 0.1, n: 0 };
    const ys = logs.has(c.id) ? deseason(logs.get(c.id)!) : [];
    const n = ys.length;

    let theta: number;
    let postVar: number;
    if (!pooling) {
      theta = n ? mean(ys) : prior.mu;
      postVar = n ? sigma2 / n : prior.tau2;
    } else {
      const prec = n / sigma2 + 1 / prior.tau2;
      theta = (n ? (n * mean(ys)) / sigma2 : 0) / prec + prior.mu / prior.tau2 / prec;
      postVar = 1 / prec;
    }
    const mu = theta + monthEffect[monthOf(lastDate)] + Math.log(kg);
    const sigma = Math.sqrt(sigma2 + postVar);
    // median of a lognormal is exp(mu); we report the median as the "expected" date
    forecasts.set(c.id, {
      customerId: c.id,
      lastBooking: lastDate,
      n,
      mu,
      sigma,
      expected: addDays(lastDate, Math.exp(mu)),
      lo80: addDays(lastDate, Math.exp(mu - z80 * sigma)),
      hi80: addDays(lastDate, Math.exp(mu + z80 * sigma)),
    });
  }

  return { sigma2, groups, monthEffect, forecasts };
}

/**
 * P(customer books within the next h days | has not booked in the e days since
 * the last refill). This is what drives the morning call list and the stock
 * plan, rather than the point forecast.
 */
export function probDueWithin(f: Forecast, today: string, h: number): number {
  const e = Math.max(0, diffDays(today, f.lastBooking));
  const Fe = lognormCdf(e + 0.5, f.mu, f.sigma);
  const Feh = lognormCdf(e + h + 0.5, f.mu, f.sigma);
  if (1 - Fe < 1e-6) return 1;
  return Math.min(1, Math.max(0, (Feh - Fe) / (1 - Fe)));
}

export interface BacktestRow {
  method: string;
  mae: number;
  rmse: number;
  within3: number;
  coverage80?: number;
  n: number;
}

/**
 * Hold-out check: fit on everything before `cutoff`, then predict the date of
 * each customer's first booking after the cutoff. Customers who did not book
 * again are skipped (they would be censored in a proper survival setup).
 */
export function backtest(customers: Customer[], bookings: Booking[], cutoff: string): BacktestRow[] {
  const train = bookingsByCustomer(bookings, cutoff);
  const all = bookingsByCustomer(bookings);
  const asOf = addDays(cutoff, -1);
  const pooled = fitForecaster(customers, bookings, asOf);
  const noPool = fitForecaster(customers, bookings, asOf, { pooling: false });
  const noSeason = fitForecaster(customers, bookings, asOf, { seasonal: false });

  const allIntervals = [...train.values()].flatMap((bs) => intervalsOf(bs).map((x) => x.days));
  const globalMedian = median(allIntervals);

  const errs: Record<string, number[]> = { 'Fixed (book median)': [], 'Same as last gap': [], 'Customer mean gap': [], 'Season, no pooling': [], 'Pooled, no season': [], 'Pooled + season (ours)': [] };
  let covered = 0;
  let total = 0;

  for (const c of customers) {
    const tr = train.get(c.id);
    if (!tr || tr.length < 1) continue;
    const last = tr[tr.length - 1];
    const next = all.get(c.id)?.find((b) => b.bookedOn >= cutoff);
    if (!next) continue;
    const actual = diffDays(next.bookedOn, last.bookedOn);
    // skip customers whose next booking is so far out it is really churn
    if (actual > 240) continue;
    const iv = intervalsOf(tr).map((x) => x.days);
    const lastGap = iv.length ? iv[iv.length - 1] : globalMedian;
    const meanGap = iv.length ? mean(iv) : globalMedian;
    const fp = pooled.forecasts.get(c.id)!;
    const fn = noPool.forecasts.get(c.id)!;
    const fs = noSeason.forecasts.get(c.id)!;

    errs['Fixed (book median)'].push(globalMedian - actual);
    errs['Same as last gap'].push(lastGap - actual);
    errs['Customer mean gap'].push(meanGap - actual);
    errs['Season, no pooling'].push(Math.exp(fn.mu) - actual);
    errs['Pooled, no season'].push(Math.exp(fs.mu) - actual);
    errs['Pooled + season (ours)'].push(Math.exp(fp.mu) - actual);
    total++;
    if (actual >= diffDays(fp.lo80, last.bookedOn) && actual <= diffDays(fp.hi80, last.bookedOn)) covered++;
  }

  return Object.entries(errs).map(([method, e]) => ({
    method,
    n: e.length,
    mae: mean(e.map(Math.abs)),
    rmse: Math.sqrt(mean(e.map((x) => x * x))),
    within3: e.filter((x) => Math.abs(x) <= 3).length / Math.max(1, e.length),
    coverage80: method.includes('ours') ? covered / Math.max(1, total) : undefined,
  }));
}

/**
 * Expected number of bookings on each of the next `horizon` days, summed over
 * customers. Uses the discrete renewal equation
 *   m(k) = f1(k) + sum_{j<k} m(j) g(k - j)
 * so that a hotel which books every 8 days is counted twice in a 14-day window.
 */
export function expectedBookingsByDay(forecasts: Iterable<Forecast>, today: string, horizon: number, skip?: Set<string>): number[] {
  const total = new Array(horizon + 1).fill(0);
  for (const f of forecasts) {
    if (skip?.has(f.customerId)) continue;
    const m = new Array(horizon + 1).fill(0);
    const g = (d: number) => lognormCdf(d + 0.5, f.mu, f.sigma) - lognormCdf(d - 0.5, f.mu, f.sigma);
    let prev = 0;
    for (let k = 1; k <= horizon; k++) {
      const p = probDueWithin(f, today, k);
      let v = p - prev;
      prev = p;
      for (let j = 1; j < k; j++) v += m[j] * g(k - j);
      m[k] = v;
      total[k] += v;
    }
  }
  return total.slice(1);
}
