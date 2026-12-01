import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useStore } from '@/store';
import { nearestNeighbour, planDeliveries, type Plan, type Point, type Stop } from '@/lib/routing';
import { PageHeader, Stat } from '@/components/ui';

const COLORS = ['#ea580c', '#0284c7', '#16a34a', '#9333ea', '#dc2626', '#0d9488', '#ca8a04', '#db2777', '#4f46e5', '#65a30d'];
const AGENTS = ['Pintu Barman', 'Raju Tamang', 'Sujit Das', 'Bablu Roy'];

export default function DeliveriesPage() {
  const bookings = useStore((s) => s.bookings);
  const customers = useStore((s) => s.customers);
  const settings = useStore((s) => s.settings);
  const dispatch = useStore((s) => s.dispatch);
  const [cap, setCap] = useState(settings.vehicleCapacity);
  const [selected, setSelected] = useState<number | null>(null);

  const cmap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const stops: (Stop & { name: string; ward: string })[] = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'booked')
        .map((b) => {
          const c = cmap.get(b.customerId)!;
          return { id: b.id, lat: c.lat, lng: c.lng, demand: b.qty, name: c.name, ward: c.ward };
        }),
    [bookings, cmap]
  );

  const { greedy, best } = useMemo(() => ({ greedy: nearestNeighbour(settings.depot, stops, cap), best: planDeliveries(settings.depot, stops, cap) }), [stops, cap, settings.depot]);
  const saved = greedy.km - best.km;

  return (
    <div>
      <PageHeader
        title="Delivery trips"
        sub="Pending bookings grouped into vehicle trips from the godown"
        actions={
          <label className="flex items-center gap-2 text-sm">
            Cylinders per trip
            <input className="input w-20" type="number" min={4} max={120} value={cap} onChange={(e) => setCap(Math.max(4, Number(e.target.value) || 4))} />
          </label>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Drops waiting" value={stops.length} note={`${stops.reduce((s, x) => s + x.demand, 0)} cylinders`} />
        <Stat label="Trips needed" value={best.routes.length} />
        <Stat label="Planned distance" value={`${best.km.toFixed(1)} km`} note="Clarke-Wright savings + 2-opt" />
        <Stat label="Saved vs nearest-first" value={`${saved.toFixed(1)} km`} note={greedy.km ? `${((saved / greedy.km) * 100).toFixed(0)}% shorter than ${greedy.km.toFixed(1)} km` : ''} tone="good" />
      </div>

      {stops.length === 0 ? (
        <div className="card mt-4 py-10 text-center text-sm text-slate-500">Nothing waiting. New bookings will show up here.</div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-5">
          <div className="card lg:col-span-3">
            <RouteMap depot={settings.depot} plan={best} selected={selected} />
            <p className="mt-2 text-xs text-slate-500">Straight lines between stops; distances use a 1.35 road factor over straight-line distance.</p>
          </div>
          <div className="space-y-2 lg:col-span-2">
            {best.routes.map((r, i) => (
              <div key={i} className={`card cursor-pointer p-3 ${selected === i ? 'ring-2 ring-brand-400' : ''}`} onClick={() => setSelected(selected === i ? null : i)}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="h-3 w-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    Trip {i + 1}
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.stops.length} drops · {r.load} cyl · {r.km.toFixed(1)} km
                  </div>
                </div>
                {selected === i && (
                  <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm">
                    {r.stops.map((s) => {
                      const st = stops.find((x) => x.id === s.id)!;
                      return (
                        <li key={s.id}>
                          {st.name} <span className="text-xs text-slate-500">{st.ward}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
                <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <select className="input py-1 text-xs" id={`agent-${i}`} defaultValue={AGENTS[i % AGENTS.length]}>
                    {AGENTS.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                  <button
                    className="btn-primary whitespace-nowrap px-2 py-1 text-xs"
                    onClick={() => {
                      const agent = (document.getElementById(`agent-${i}`) as HTMLSelectElement).value;
                      dispatch(
                        r.stops.map((s) => s.id),
                        agent
                      );
                      setSelected(null);
                      toast.success(`Trip ${i + 1} handed to ${agent}`);
                    }}
                  >
                    Send out
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RouteMap({ depot, plan, selected }: { depot: Point; plan: Plan; selected: number | null }) {
  const W = 640;
  const H = 440;
  const pts = [depot, ...plan.routes.flatMap((r) => r.stops)];
  const k = Math.cos((depot.lat * Math.PI) / 180);
  const xs = pts.map((p) => p.lng * k);
  const ys = pts.map((p) => p.lat);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((W - 40) / (x1 - x0 || 1e-3), (H - 40) / (y1 - y0 || 1e-3));
  const px = (p: Point) => 20 + (p.lng * k - x0) * scale;
  const py = (p: Point) => H - 20 - (p.lat - y0) * scale;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-lg bg-slate-50 dark:bg-slate-800/40">
      {plan.routes.map((r, i) => {
        const dim = selected !== null && selected !== i;
        const path = [depot, ...r.stops, depot].map((p) => `${px(p).toFixed(1)},${py(p).toFixed(1)}`).join(' ');
        return (
          <g key={i} opacity={dim ? 0.15 : 1}>
            <polyline points={path} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={1.6} />
            {r.stops.map((s) => (
              <circle key={s.id} cx={px(s)} cy={py(s)} r={3.2} fill={COLORS[i % COLORS.length]} />
            ))}
          </g>
        );
      })}
      <rect x={px(depot) - 6} y={py(depot) - 6} width={12} height={12} fill="#0f172a" />
      <text x={px(depot) + 9} y={py(depot) + 4} fontSize={11} fill="#0f172a" className="dark:fill-slate-200">
        Godown
      </text>
    </svg>
  );
}
