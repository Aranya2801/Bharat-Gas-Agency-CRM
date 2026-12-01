// Flags domestic connections whose cylinders are probably ending up in hotels,
// sweet shops and dhabas. Domestic refills are cheaper than commercial ones,
// so this leak is common and it is the distributor who answers for it during
// an OMC audit.
//
// Three signals, each compared against the connection's own peer group
// (scheme + family size) using median/MAD so a handful of extreme homes do not
// shift the baseline:
//   1. burn rate (kg/day) far above similar homes
//   2. unusually regular booking gaps (a shop reorders like clockwork, a family does not)
//   3. refills over the yearly subsidised quota
// The quota signal is reported as a reason but carries no weight by default:
// big joint families cross 12 refills honestly, and in the experiments
// (research/results/diversion.csv) giving it weight lowered precision.
// Nothing here is proof. The output is a ranked list for a field visit.

import type { Booking, Customer, CylinderType } from '@/types';
import { addDays, diffDays } from './dates';
import { bookingsByCustomer, groupKey } from './forecast';
import { mad, mean, median } from './stats';

const KG: Record<CylinderType, number> = { '14.2': 14.2, '19': 19, '5': 5 };

export interface DiversionFeatures {
  customerId: string;
  refills: number;
  kgPerDay: number;
  cv: number;
}

export interface DiversionScore extends DiversionFeatures {
  zRate: number;
  zRegular: number;
  overQuota: number;
  score: number;
  reasons: string[];
}

export interface DiversionOptions {
  windowDays?: number;
  quota?: number;
  /** weights used in the combined score, exposed for the ablation in research/ */
  wRegular?: number;
  wQuota?: number;
  threshold?: number;
}

export function diversionFeatures(customers: Customer[], bookings: Booking[], asOf: string, windowDays = 365): DiversionFeatures[] {
  const from = addDays(asOf, -windowDays);
  const byCust = bookingsByCustomer(bookings.filter((b) => b.bookedOn > from && b.bookedOn <= asOf));
  const out: DiversionFeatures[] = [];
  for (const c of customers) {
    if (c.category !== 'domestic') continue;
    const bs = byCust.get(c.id);
    if (!bs || bs.length < 4) continue;
    const span = diffDays(bs[bs.length - 1].bookedOn, bs[0].bookedOn);
    if (span < 30) continue;
    // gas used between the first and last booking = everything except the last cylinder
    const kg = bs.slice(0, -1).reduce((s, b) => s + KG[b.cylinder] * b.qty, 0);
    const gaps: number[] = [];
    for (let i = 1; i < bs.length; i++) gaps.push(diffDays(bs[i].bookedOn, bs[i - 1].bookedOn));
    const g = gaps.filter((x) => x >= 3);
    const m = mean(g);
    const sd = Math.sqrt(mean(g.map((x) => (x - m) ** 2)));
    out.push({ customerId: c.id, refills: bs.length, kgPerDay: kg / span, cv: sd / m });
  }
  return out;
}

export function scoreDiversion(customers: Customer[], bookings: Booking[], asOf: string, opts: DiversionOptions = {}): DiversionScore[] {
  const quota = opts.quota ?? 12;
  const wRegular = opts.wRegular ?? 0.5;
  const wQuota = opts.wQuota ?? 0;
  const windowDays = opts.windowDays ?? 365;
  const threshold = opts.threshold ?? 3;
  const feats = diversionFeatures(customers, bookings, asOf, windowDays);
  const cmap = new Map(customers.map((c) => [c.id, c]));

  const groups = new Map<string, DiversionFeatures[]>();
  for (const f of feats) {
    const g = groupKey(cmap.get(f.customerId)!);
    const arr = groups.get(g);
    if (arr) arr.push(f);
    else groups.set(g, [f]);
  }

  const out: DiversionScore[] = [];
  for (const [, fs] of groups) {
    const lr = fs.map((f) => Math.log(f.kgPerDay));
    const lcv = fs.map((f) => Math.log(f.cv + 0.01));
    const mr = median(lr);
    const sr = Math.max(mad(lr), 0.05);
    const mc = median(lcv);
    const sc = Math.max(mad(lcv), 0.05);
    fs.forEach((f, i) => {
      const zRate = (lr[i] - mr) / sr;
      const zRegular = -(lcv[i] - mc) / sc;
      const yearly = (f.refills * 365) / windowDays;
      const overQuota = Math.max(0, yearly - quota);
      const score = zRate + wRegular * Math.max(0, zRegular) + wQuota * overQuota;
      const reasons: string[] = [];
      if (zRate > 2) reasons.push(`uses ${Math.exp(lr[i] - mr).toFixed(1)}x the gas of similar homes`);
      if (zRegular > 1.5) reasons.push('books at very regular intervals');
      if (overQuota > 0) reasons.push(`${Math.round(yearly)} refills/yr, quota ${quota}`);
      out.push({ ...f, zRate, zRegular, overQuota, score, reasons: score >= threshold ? reasons : [] });
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** precision@k and recall@k against simulated ground truth */
export function evaluateRanking(ranked: { customerId: string }[], truth: Set<string>, k: number) {
  const top = ranked.slice(0, k);
  const hits = top.filter((r) => truth.has(r.customerId)).length;
  return { k, hits, precision: hits / Math.max(1, top.length), recall: hits / Math.max(1, truth.size) };
}
