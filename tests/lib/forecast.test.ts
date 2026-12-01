import { generateDataset } from '@/data/generate';
import { addDays, diffDays } from '@/lib/dates';
import { backtest, fitForecaster, intervalsOf, probDueWithin } from '@/lib/forecast';
import type { Booking } from '@/types';

const TODAY = '2026-12-01';
const data = generateDataset(TODAY, { customers: 400 });

describe('intervalsOf', () => {
  it('skips re-bookings inside 3 days', () => {
    const mk = (d: string): Booking => ({ id: d, customerId: 'x', bookedOn: d, status: 'delivered', cylinder: '14.2', qty: 1, amount: 0 });
    const iv = intervalsOf([mk('2026-01-01'), mk('2026-01-02'), mk('2026-02-05')]);
    expect(iv.map((x) => x.days)).toEqual([34]);
  });
});

describe('fitForecaster', () => {
  const model = fitForecaster(data.customers, data.bookings, TODAY);

  it('gives every customer a forecast with ordered bounds', () => {
    expect(model.forecasts.size).toBe(data.customers.length);
    for (const f of model.forecasts.values()) {
      expect(f.lo80 <= f.expected && f.expected <= f.hi80).toBe(true);
    }
  });

  it('picks up the winter bump (shorter gaps in Dec/Jan than in Jun/Jul)', () => {
    const winter = model.monthEffect[0] + model.monthEffect[11];
    const summer = model.monthEffect[5] + model.monthEffect[6];
    expect(winter).toBeLessThan(summer);
  });

  it('due-probability rises with the horizon', () => {
    const f = [...model.forecasts.values()][0];
    const p1 = probDueWithin(f, TODAY, 1);
    const p7 = probDueWithin(f, TODAY, 7);
    expect(p7).toBeGreaterThanOrEqual(p1);
    expect(p7).toBeLessThanOrEqual(1);
  });
});

describe('backtest', () => {
  const rows = backtest(data.customers, data.bookings, addDays(TODAY, -120));
  const get = (m: string) => rows.find((r) => r.method.startsWith(m))!;

  it('pooled seasonal model beats the naive baselines', () => {
    expect(get('Pooled + season').mae).toBeLessThan(get('Same as last gap').mae);
    expect(get('Pooled + season').mae).toBeLessThan(get('Fixed').mae);
  });

  it('80% interval covers roughly 80%', () => {
    const cov = get('Pooled + season').coverage80!;
    expect(cov).toBeGreaterThan(0.7);
    expect(cov).toBeLessThan(0.9);
  });
});

it('generator is deterministic', () => {
  const again = generateDataset(TODAY, { customers: 400 });
  expect(again.bookings.length).toBe(data.bookings.length);
  expect(diffDays(again.bookings[10].bookedOn, data.bookings[10].bookedOn)).toBe(0);
});
