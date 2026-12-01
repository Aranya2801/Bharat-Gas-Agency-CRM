import { useMemo } from 'react';
import { useStore } from '@/store';
import { fitForecaster, probDueWithin, type ForecastModel } from '@/lib/forecast';
import { scoreDiversion, type DiversionScore } from '@/lib/diversion';
import { todayISO } from '@/lib/dates';

// Fitting takes ~50 ms on the demo book, so it is shared through a module-level
// cache keyed on the bookings array (which only changes identity on edits).
let last: { key: unknown; model: ForecastModel; diversion: DiversionScore[] } | null = null;

export function useAnalytics() {
  const customers = useStore((s) => s.customers);
  const bookings = useStore((s) => s.bookings);
  const quota = useStore((s) => s.settings.subsidisedQuota);
  const today = todayISO();

  return useMemo(() => {
    if (!last || last.key !== bookings) {
      const model = fitForecaster(customers, bookings, today);
      const diversion = scoreDiversion(customers, bookings, today, { quota });
      last = { key: bookings, model, diversion };
    }
    const { model, diversion } = last;
    const openIds = new Set(bookings.filter((b) => b.status === 'booked' || b.status === 'out_for_delivery').map((b) => b.customerId));
    return {
      today,
      model,
      diversion,
      openIds,
      pDue: (customerId: string, h: number) => {
        const f = model.forecasts.get(customerId);
        return f ? probDueWithin(f, today, h) : 0;
      },
    };
  }, [customers, bookings, quota, today]);
}
