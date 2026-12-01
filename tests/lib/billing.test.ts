import { splitGst } from '@/lib/billing';
import { reorderPoints } from '@/lib/inventory';

describe('splitGst', () => {
  it('domestic refill at 5% adds back to the printed price', () => {
    const l = splitGst(929, 'domestic');
    expect(l.rate).toBe(0.05);
    expect(l.taxable + l.cgst + l.sgst).toBeCloseTo(929, 2);
    expect(l.taxable).toBeCloseTo(884.76, 1);
  });

  it('commercial uses 18%', () => {
    const l = splitGst(1789, 'commercial');
    expect(l.cgst + l.sgst).toBeCloseTo(1789 - 1789 / 1.18, 1);
  });
});

describe('reorderPoints', () => {
  it('matches the Bernoulli-sum formula', () => {
    const items = Array.from({ length: 100 }, () => ({ cylinder: '14.2' as const, qty: 1, p: 0.2 }));
    const [r] = reorderPoints(items, 0.95);
    expect(r.expected).toBeCloseTo(20);
    expect(r.sd).toBeCloseTo(4);
    expect(r.reorderPoint).toBe(Math.ceil(20 + 1.6449 * 4));
  });
});
