import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '@/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { backtest } from '@/lib/forecast';
import { evaluateRanking } from '@/lib/diversion';
import { addDays } from '@/lib/dates';
import { PageHeader, Tag } from '@/components/ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function InsightsPage() {
  const customers = useStore((s) => s.customers);
  const bookings = useStore((s) => s.bookings);
  const truth = useStore((s) => s.groundTruth);
  const { today, model, diversion } = useAnalytics();
  const [k, setK] = useState(30);

  const bt = useMemo(() => backtest(customers, bookings, addDays(today, -120)), [customers, bookings, today]);
  const season = model.monthEffect.map((e, m) => ({ month: MONTHS[m], pct: Math.round((Math.exp(e) - 1) * 1000) / 10 }));
  const truthSet = useMemo(() => new Set(truth), [truth]);
  const evals = [10, 30, 60].map((kk) => evaluateRanking(diversion, truthSet, kk));
  const cmap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const flagged = diversion.filter((d) => d.score >= 3);

  return (
    <div>
      <PageHeader title="Insights" sub="The models behind the call list, stock advice and review flags. Full write-up in research/paper.md." />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="font-medium">How well do we predict the next refill?</h2>
          <p className="mt-1 text-xs text-slate-500">
            Fit on bookings up to 120 days ago, then predict each household's first booking after that date. Error in days.
          </p>
          <table className="table mt-3">
            <thead>
              <tr>
                <th>Method</th>
                <th className="text-right">MAE</th>
                <th className="text-right">RMSE</th>
                <th className="text-right">within 3 d</th>
              </tr>
            </thead>
            <tbody>
              {bt.map((r) => (
                <tr key={r.method} className={r.method.includes('ours') ? 'font-medium' : ''}>
                  <td>{r.method}</td>
                  <td className="text-right tabular-nums">{r.mae.toFixed(1)}</td>
                  <td className="text-right tabular-nums">{r.rmse.toFixed(1)}</td>
                  <td className="text-right tabular-nums">{Math.round(r.within3 * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">
            {bt[0]?.n} households. The 80% interval of the pooled model contained the actual date for{' '}
            {Math.round((bt.find((r) => r.coverage80 !== undefined)?.coverage80 ?? 0) * 100)}% of them.
          </p>
        </section>

        <section className="card">
          <h2 className="font-medium">Season effect on refill gaps</h2>
          <p className="mt-1 text-xs text-slate-500">Negative means households run out faster that month (winter: hot water, more cooking).</p>
          <div className="mt-2 h-56">
            <ResponsiveContainer>
              <BarChart data={season} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} unit="%" />
                <Tooltip formatter={(v) => `${v}%`} />
                <Bar dataKey="pct" name="Gap length vs average">
                  {season.map((s) => (
                    <Cell key={s.month} fill={s.pct < 0 ? '#0284c7' : '#ea580c'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-500">Pooled within-household spread: sigma = {Math.sqrt(model.sigma2).toFixed(3)} on the log scale.</p>
        </section>
      </div>

      <section className="card mt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-medium">Domestic connections to visit</h2>
            <p className="mt-1 text-xs text-slate-500">
              Ranked by how far each home's gas use and booking regularity sit from similar homes. {flagged.length} above the review threshold.
            </p>
          </div>
          <select className="input w-auto" value={k} onChange={(e) => setK(Number(e.target.value))}>
            <option value={10}>Top 10</option>
            <option value={30}>Top 30</option>
            <option value={60}>Top 60</option>
          </select>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {evals.map((e) => (
            <Tag key={e.k} tone="blue">
              precision@{e.k}: {Math.round(e.precision * 100)}%
            </Tag>
          ))}
          <span className="text-slate-500">scored against the simulator's planted diverters ({truth.length}), demo data only</span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Customer</th>
                <th>Members</th>
                <th className="text-right">kg/day</th>
                <th className="text-right">Refills (12 mo)</th>
                <th className="text-right">Score</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              {diversion.slice(0, k).map((d, i) => {
                const c = cmap.get(d.customerId)!;
                return (
                  <tr key={d.customerId}>
                    <td className="text-slate-400">{i + 1}</td>
                    <td>
                      {c.name} <span className="text-xs text-slate-500">{c.ward}</span>
                      {truthSet.has(c.id) && (
                        <span className="ml-1 text-[10px] text-slate-400" title="planted by the simulator">
                          (sim)
                        </span>
                      )}
                    </td>
                    <td>{c.members}</td>
                    <td className="text-right tabular-nums">{d.kgPerDay.toFixed(2)}</td>
                    <td className="text-right tabular-nums">{d.refills}</td>
                    <td className="text-right tabular-nums">{d.score.toFixed(1)}</td>
                    <td className="text-xs text-slate-600 dark:text-slate-400">{d.reasons.join('; ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
