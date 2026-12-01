import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Area, Bar, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '@/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { addDays, fmtDate, fmtINR } from '@/lib/dates';
import { expectedBookingsByDay } from '@/lib/forecast';
import { PageHeader, Stat } from '@/components/ui';

export default function DashboardPage() {
  const bookings = useStore((s) => s.bookings);
  const customers = useStore((s) => s.customers);
  const stock = useStore((s) => s.stock);
  const { today, pDue, openIds, model } = useAnalytics();

  const stats = useMemo(() => {
    const d30 = addDays(today, -29);
    const d60 = addDays(today, -59);
    let todayCount = 0;
    let pending = 0;
    let out = 0;
    let rev = 0;
    let revPrev = 0;
    for (const b of bookings) {
      if (b.bookedOn === today && b.status !== 'cancelled') todayCount++;
      if (b.status === 'booked') pending++;
      if (b.status === 'out_for_delivery') out++;
      if (b.status === 'delivered' && b.deliveredOn) {
        if (b.deliveredOn >= d30) rev += b.amount;
        else if (b.deliveredOn >= d60) revPrev += b.amount;
      }
    }
    return { todayCount, pending, out, rev, revPrev };
  }, [bookings, today]);

  const chart = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) if (b.status !== 'cancelled') counts.set(b.bookedOn, (counts.get(b.bookedOn) ?? 0) + 1);
    const rows: { day: string; actual?: number; expected?: number }[] = [];
    for (let i = -44; i <= 0; i++) {
      const d = addDays(today, i);
      rows.push({ day: d, actual: counts.get(d) ?? 0 });
    }
    const exp = expectedBookingsByDay(model.forecasts.values(), today, 14, openIds);
    exp.forEach((e, i) => rows.push({ day: addDays(today, i + 1), expected: Math.round(e * 10) / 10 }));
    return rows;
  }, [bookings, today, model, openIds]);

  const callList = useMemo(
    () =>
      customers
        .filter((c) => c.category === 'domestic' && !openIds.has(c.id))
        .map((c) => ({ c, p: pDue(c.id, 3) }))
        .filter((x) => x.p > 0.6)
        .sort((a, b) => b.p - a.p),
    [customers, openIds, pDue]
  );

  const low = stock.filter((s) => s.cylinder === '14.2' ? s.full < 250 : s.full < 25);
  const delta = stats.revPrev ? ((stats.rev - stats.revPrev) / stats.revPrev) * 100 : 0;
  const next7 = chart.filter((r) => r.day > today && r.day <= addDays(today, 7)).reduce((s, r) => s + (r.expected ?? 0), 0);

  return (
    <div>
      <PageHeader title="Dashboard" sub={fmtDate(today)} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Booked today" value={stats.todayCount} note={`${Math.round(next7)} expected over the next 7 days`} />
        <Stat label="Waiting for dispatch" value={stats.pending} note={`${stats.out} out for delivery`} tone={stats.pending > 60 ? 'warn' : undefined} />
        <Stat label="Sales, last 30 days" value={fmtINR(stats.rev)} note={`${delta >= 0 ? '+' : ''}${delta.toFixed(1)}% vs the 30 days before`} tone={delta >= 0 ? 'good' : 'bad'} />
        <Stat
          label="Full 14.2 kg in godown"
          value={stock.find((s) => s.cylinder === '14.2')?.full ?? 0}
          note={low.length ? `Low: ${low.map((l) => l.cylinder + ' kg').join(', ')}` : 'Stock OK'}
          tone={low.length ? 'bad' : 'good'}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-medium">Daily bookings</h2>
            <span className="text-xs text-slate-500">last 45 days and model forecast for the next 14</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer>
              <ComposedChart data={chart} margin={{ left: -20, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(8)} fontSize={11} interval={4} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip labelFormatter={(d) => fmtDate(String(d))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="actual" name="Booked" fill="#ea580c" radius={[3, 3, 0, 0]} />
                <Area dataKey="expected" name="Expected" stroke="#0284c7" fill="#0284c7" fillOpacity={0.15} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-medium">Likely to run out soon</h2>
            <span className="text-xs text-slate-500">{callList.length} homes</span>
          </div>
          <p className="mb-2 text-xs text-slate-500">No open booking and more than 60% chance of booking in the next 3 days. Worth an SMS reminder.</p>
          <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
            {callList.slice(0, 25).map(({ c, p }) => (
              <li key={c.id} className="flex justify-between py-1.5">
                <span className="truncate">
                  {c.name} <span className="text-xs text-slate-400">{c.ward}</span>
                </span>
                <span className="tabular-nums text-slate-500">{Math.round(p * 100)}%</span>
              </li>
            ))}
          </ul>
          <Link to="/insights" className="mt-2 inline-block text-xs text-brand-700 hover:underline">
            How this is calculated
          </Link>
        </div>
      </div>
    </div>
  );
}
