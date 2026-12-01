import { mad, median, normCdf, normInv, quantile, rng } from '@/lib/stats';

describe('stats helpers', () => {
  it('median and quantile', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(quantile([0, 10], 0.25)).toBe(2.5);
  });

  it('MAD matches sigma for a normal sample', () => {
    const r = rng(7);
    const xs = Array.from({ length: 20000 }, () => 3 * r.normal());
    expect(mad(xs)).toBeCloseTo(3, 1);
  });

  it('normInv is the inverse of normCdf', () => {
    for (const p of [0.01, 0.1, 0.5, 0.9, 0.95, 0.999]) {
      expect(normCdf(normInv(p))).toBeCloseTo(p, 5);
    }
    expect(normInv(0.975)).toBeCloseTo(1.96, 2);
  });

  it('rng is reproducible', () => {
    const a = rng(42);
    const b = rng(42);
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
  });
});
