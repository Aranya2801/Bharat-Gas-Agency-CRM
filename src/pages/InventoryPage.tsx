import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useStore } from '@/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { reorderPoints, type DemandItem } from '@/lib/inventory';
import { fmtDate } from '@/lib/dates';
import { Field, PageHeader } from '@/components/ui';
import type { CylinderType, StockMove } from '@/types';

export default function InventoryPage() {
  const stock = useStore((s) => s.stock);
  const moves = useStore((s) => s.moves);
  const customers = useStore((s) => s.customers);
  const bookings = useStore((s) => s.bookings);
  const settings = useStore((s) => s.settings);
  const adjust = useStore((s) => s.adjustStock);
  const { pDue, openIds } = useAnalytics();

  const advice = useMemo(() => {
    const L = settings.leadTimeDays;
    const lastQty = new Map<string, number>();
    const open = new Map<CylinderType, number>();
    for (const b of bookings) {
      if (b.status === 'cancelled') continue;
      lastQty.set(b.customerId, b.qty);
      if (b.status === 'booked' || b.status === 'out_for_delivery') open.set(b.cylinder, (open.get(b.cylinder) ?? 0) + b.qty);
    }
    const items: DemandItem[] = customers
      .filter((c) => c.active && !openIds.has(c.id))
      .map((c) => ({ cylinder: c.cylinder, qty: lastQty.get(c.id) ?? 1, p: pDue(c.id, L) }));
    return reorderPoints(items, settings.serviceLevel).map((r) => ({ ...r, open: open.get(r.cylinder) ?? 0 }));
  }, [customers, bookings, openIds, pDue, settings.leadTimeDays, settings.serviceLevel]);

  const [cyl, setCyl] = useState<CylinderType>('14.2');
  const [kind, setKind] = useState<StockMove['kind']>('receipt');
  const [qty, setQty] = useState(0);
  const [note, setNote] = useState('');

  return (
    <div>
      <PageHeader title="Stock" sub={`Reorder advice uses a ${settings.leadTimeDays}-day plant lead time at ${Math.round(settings.serviceLevel * 100)}% service level`} />

      <div className="grid gap-3 md:grid-cols-3">
        {stock.map((s) => {
          const a = advice.find((x) => x.cylinder === s.cylinder);
          const need = a ? a.reorderPoint + a.open : 0;
          const short = s.full < need;
          return (
            <div key={s.cylinder} className="card">
              <div className="flex items-baseline justify-between">
                <h2 className="font-medium">{s.cylinder} kg</h2>
                {short ? <span className="text-xs font-medium text-red-600">Place indent</span> : <span className="text-xs text-emerald-600">OK</span>}
              </div>
              <div className="mt-2 grid grid-cols-3 text-center">
                <div>
                  <div className="text-2xl font-semibold tabular-nums">{s.full}</div>
                  <div className="text-xs text-slate-500">full</div>
                </div>
                <div>
                  <div className="text-2xl font-semibold tabular-nums text-slate-500">{s.empty}</div>
                  <div className="text-xs text-slate-500">empty</div>
                </div>
                <div>
                  <div className="text-2xl font-semibold tabular-nums text-red-500">{s.defective}</div>
                  <div className="text-xs text-slate-500">defective</div>
                </div>
              </div>
              {a && (
                <div className="mt-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                  {a.open} already booked + about {a.expected.toFixed(0)} (sd {a.sd.toFixed(1)}) new over the lead time. Keep at least <b>{need}</b> full.
                  {short && <> Short by {need - s.full}.</>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card">
          <h2 className="mb-3 font-medium">Record a stock movement</h2>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Cylinder">
                <select className="input" value={cyl} onChange={(e) => setCyl(e.target.value as CylinderType)}>
                  <option value="14.2">14.2 kg</option>
                  <option value="19">19 kg</option>
                  <option value="5">5 kg</option>
                </select>
              </Field>
              <Field label="Type">
                <select className="input" value={kind} onChange={(e) => setKind(e.target.value as StockMove['kind'])}>
                  <option value="receipt">Load received from plant</option>
                  <option value="return">Returned full</option>
                  <option value="defective">Marked defective</option>
                </select>
              </Field>
            </div>
            <Field label="Quantity">
              <input className="input" type="number" min={0} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
            </Field>
            <Field label="Note (truck no., challan)">
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <button
              className="btn-primary w-full"
              disabled={qty <= 0}
              onClick={() => {
                const s = stock.find((x) => x.cylinder === cyl)!;
                if (kind === 'defective' && qty > s.full) return toast.error('More than the full stock on hand');
                adjust(cyl, kind, qty, note || undefined);
                toast.success('Stock updated');
                setQty(0);
                setNote('');
              }}
            >
              Save
            </button>
          </div>
        </div>

        <div className="card overflow-x-auto p-0 lg:col-span-2">
          <h2 className="px-4 pt-4 font-medium">Recent movements</h2>
          <table className="table mt-2">
            <thead>
              <tr>
                <th>Date</th>
                <th>Cylinder</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {moves.slice(0, 40).map((m) => (
                <tr key={m.id}>
                  <td>{fmtDate(m.date)}</td>
                  <td>{m.cylinder} kg</td>
                  <td className="capitalize">{m.kind}</td>
                  <td className="tabular-nums">{m.qty}</td>
                  <td className="text-slate-500">{m.note}</td>
                </tr>
              ))}
              {moves.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No movements recorded yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
