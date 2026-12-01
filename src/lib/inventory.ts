// Reorder point from the refill forecasts.
//
// Over the plant lead time L, customer i books with probability p_i (from
// probDueWithin) and takes q_i cylinders. Treating customers as independent,
// demand D = sum(q_i * Bernoulli(p_i)), so
//   E[D] = sum(q_i p_i),  Var[D] = sum(q_i^2 p_i (1 - p_i))
// and the reorder point is E[D] + z * sd(D). The usual rule of thumb at
// agencies ("keep a week's average sales") ignores both the seasonality and
// who is actually about to run out.

import type { CylinderType } from '@/types';
import { normInv } from './stats';

export interface DemandItem {
  cylinder: CylinderType;
  qty: number;
  p: number;
}

export interface ReorderAdvice {
  cylinder: CylinderType;
  expected: number;
  sd: number;
  reorderPoint: number;
}

export function reorderPoints(items: DemandItem[], serviceLevel: number): ReorderAdvice[] {
  const z = normInv(serviceLevel);
  const acc = new Map<CylinderType, { m: number; v: number }>();
  for (const it of items) {
    const a = acc.get(it.cylinder) ?? { m: 0, v: 0 };
    a.m += it.qty * it.p;
    a.v += it.qty * it.qty * it.p * (1 - it.p);
    acc.set(it.cylinder, a);
  }
  return [...acc.entries()].map(([cylinder, { m, v }]) => ({
    cylinder,
    expected: m,
    sd: Math.sqrt(v),
    reorderPoint: Math.ceil(m + z * Math.sqrt(v)),
  }));
}
