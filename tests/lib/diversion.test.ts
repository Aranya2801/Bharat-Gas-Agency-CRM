import { generateDataset } from '@/data/generate';
import { evaluateRanking, scoreDiversion } from '@/lib/diversion';

const TODAY = '2026-12-01';
const data = generateDataset(TODAY, { customers: 1500 });
const truth = new Set(data.groundTruth);

describe('scoreDiversion', () => {
  const ranked = scoreDiversion(data.customers, data.bookings, TODAY);

  it('only scores domestic connections', () => {
    const cat = new Map(data.customers.map((c) => [c.id, c.category]));
    expect(ranked.every((r) => cat.get(r.customerId) === 'domestic')).toBe(true);
  });

  it('top of the list is mostly simulated diverters', () => {
    const { precision } = evaluateRanking(ranked, truth, 30);
    // base rate is ~4%, so anything near this is far better than random visits
    expect(precision).toBeGreaterThan(0.7);
  });

  it('flagged rows carry at least one reason', () => {
    for (const r of ranked.filter((x) => x.score >= 3)) expect(r.reasons.length).toBeGreaterThan(0);
  });
});
