import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Download, Plus, Search } from 'lucide-react';
import { useStore } from '@/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { downloadCsv } from '@/lib/csv';
import { fmtDate, fmtINR, todayISO } from '@/lib/dates';
import { Field, Modal, PageHeader, Pager, StatusBadge, Tag } from '@/components/ui';
import type { Customer } from '@/types';

const PAGE = 25;

export default function CustomersPage() {
  const customers = useStore((s) => s.customers);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [ward, setWard] = useState('');
  const [flag, setFlag] = useState('');
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { diversion } = useAnalytics();

  const flagged = useMemo(() => new Set(diversion.filter((d) => d.score >= 3).map((d) => d.customerId)), [diversion]);
  const wards = useMemo(() => [...new Set(customers.map((c) => c.ward))].sort(), [customers]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return customers.filter((c) => {
      if (cat === 'pmuy' ? c.scheme !== 'pmuy' : cat && c.category !== cat) return false;
      if (ward && c.ward !== ward) return false;
      if (flag === 'kyc' && c.kycDone) return false;
      if (flag === 'review' && !flagged.has(c.id)) return false;
      if (flag === 'blocked' && c.active) return false;
      if (!s) return true;
      return c.name.toLowerCase().includes(s) || c.consumerNo.includes(s) || c.phone.includes(s) || c.id.toLowerCase() === s;
    });
  }, [customers, q, cat, ward, flag, flagged]);

  const pages = Math.ceil(rows.length / PAGE);
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div>
      <PageHeader
        title="Customers"
        sub={`${customers.length.toLocaleString('en-IN')} connections`}
        actions={
          <>
            <button
              className="btn-ghost"
              onClick={() =>
                downloadCsv(
                  `customers-${todayISO()}.csv`,
                  rows.map(({ lat: _a, lng: _b, ...c }) => c)
                )
              }
            >
              <Download size={16} /> Export CSV
            </button>
            <button className="btn-primary" onClick={() => setAdding(true)}>
              <Plus size={16} /> New connection
            </button>
          </>
        }
      />

      <div className="card mb-3 flex flex-wrap gap-2 p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            className="input pl-8"
            placeholder="Name, consumer no. or phone"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <select className="input w-auto" value={cat} onChange={(e) => (setCat(e.target.value), setPage(0))}>
          <option value="">All types</option>
          <option value="domestic">Domestic</option>
          <option value="pmuy">PMUY</option>
          <option value="commercial">Commercial</option>
        </select>
        <select className="input w-auto" value={ward} onChange={(e) => (setWard(e.target.value), setPage(0))}>
          <option value="">All areas</option>
          {wards.map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
        <select className="input w-auto" value={flag} onChange={(e) => (setFlag(e.target.value), setPage(0))}>
          <option value="">Any status</option>
          <option value="kyc">KYC pending</option>
          <option value="review">Flagged for review</option>
          <option value="blocked">Blocked</option>
        </select>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Consumer no.</th>
              <th>Name</th>
              <th>Area</th>
              <th>Type</th>
              <th>Members</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50" onClick={() => setOpenId(c.id)}>
                <td className="font-mono text-xs">{c.consumerNo}</td>
                <td>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-xs text-slate-500">{c.phone}</div>
                </td>
                <td>{c.ward}</td>
                <td className="space-x-1">
                  <Tag tone={c.category === 'commercial' ? 'blue' : 'slate'}>{c.category === 'commercial' ? `Commercial ${c.cylinder} kg` : `${c.cylinder} kg`}</Tag>
                  {c.scheme === 'pmuy' && <Tag tone="green">PMUY</Tag>}
                  {c.dbc && <Tag>DBC</Tag>}
                </td>
                <td className="tabular-nums">{c.category === 'commercial' ? '-' : c.members}</td>
                <td className="space-x-1 text-right">
                  {!c.kycDone && <Tag tone="orange">KYC</Tag>}
                  {flagged.has(c.id) && <Tag tone="red">Review</Tag>}
                  {!c.active && <Tag tone="red">Blocked</Tag>}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No customers match
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={pages} onPage={setPage} />

      <AddCustomer open={adding} onClose={() => setAdding(false)} />
      {openId && <CustomerDetail id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

const schema = z.object({
  name: z.string().trim().min(3, 'Enter the full name'),
  phone: z.string().regex(/^[6-9]\d{9}$/, '10-digit mobile number'),
  ward: z.string().min(1, 'Pick an area'),
  address: z.string().trim().min(8, 'Address is too short'),
  category: z.enum(['domestic', 'commercial']),
  scheme: z.enum(['regular', 'pmuy']),
  members: z.coerce.number().int().min(1).max(20),
  dbc: z.boolean(),
  kycDone: z.boolean(),
});

function AddCustomer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const add = useStore((s) => s.addCustomer);
  const customers = useStore((s) => s.customers);
  const wards = useMemo(() => [...new Set(customers.map((c) => c.ward))].sort(), [customers]);
  const blank = { name: '', phone: '', ward: '', address: '', category: 'domestic', scheme: 'regular', members: 4, dbc: false, kycDone: false };
  const [form, setForm] = useState<Record<string, unknown>>(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    const r = schema.safeParse(form);
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    const d = r.data;
    if (d.category === 'commercial' && d.scheme === 'pmuy') {
      setErrors({ scheme: 'PMUY is only for domestic connections' });
      return;
    }
    if (customers.some((c) => c.phone === d.phone)) {
      setErrors({ phone: 'This number already has a connection (one connection per household)' });
      return;
    }
    // place new homes at the ward centre until someone pins them on a map
    const peers = customers.filter((c) => c.ward === d.ward);
    const lat = peers.reduce((s, c) => s + c.lat, 0) / peers.length;
    const lng = peers.reduce((s, c) => s + c.lng, 0) / peers.length;
    const c = add({ ...d, lat, lng, cylinder: d.category === 'commercial' ? '19' : '14.2', joinedOn: todayISO(), dbc: d.category === 'domestic' && d.dbc });
    toast.success(`Connection ${c.consumerNo} created`);
    setForm(blank);
    setErrors({});
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="New connection">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field label="Name" error={errors.name}>
            <input className="input" value={String(form.name)} onChange={(e) => set('name', e.target.value)} />
          </Field>
        </div>
        <Field label="Mobile" error={errors.phone}>
          <input className="input" inputMode="numeric" maxLength={10} value={String(form.phone)} onChange={(e) => set('phone', e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Area" error={errors.ward}>
          <select className="input" value={String(form.ward)} onChange={(e) => set('ward', e.target.value)}>
            <option value="">Select</option>
            {wards.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </Field>
        <div className="col-span-2">
          <Field label="Address" error={errors.address}>
            <input className="input" value={String(form.address)} onChange={(e) => set('address', e.target.value)} />
          </Field>
        </div>
        <Field label="Type">
          <select className="input" value={String(form.category)} onChange={(e) => set('category', e.target.value)}>
            <option value="domestic">Domestic (14.2 kg)</option>
            <option value="commercial">Commercial (19 kg)</option>
          </select>
        </Field>
        <Field label="Scheme" error={errors.scheme}>
          <select className="input" value={String(form.scheme)} onChange={(e) => set('scheme', e.target.value)}>
            <option value="regular">Regular</option>
            <option value="pmuy">PMUY</option>
          </select>
        </Field>
        <Field label="Family members" error={errors.members}>
          <input className="input" type="number" min={1} max={20} value={String(form.members)} onChange={(e) => set('members', e.target.value)} />
        </Field>
        <div className="flex flex-col justify-end gap-1.5 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={Boolean(form.dbc)} onChange={(e) => set('dbc', e.target.checked)} /> Double cylinder (DBC)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={Boolean(form.kycDone)} onChange={(e) => set('kycDone', e.target.checked)} /> KYC documents collected
          </label>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={submit}>
          Save
        </button>
      </div>
    </Modal>
  );
}

function CustomerDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const c = useStore((s) => s.customers.find((x) => x.id === id)) as Customer;
  const allBookings = useStore((s) => s.bookings);
  const update = useStore((s) => s.updateCustomer);
  const addBooking = useStore((s) => s.addBooking);
  const { model, diversion, pDue } = useAnalytics();
  const history = useMemo(() => allBookings.filter((b) => b.customerId === id).reverse(), [allBookings, id]);
  const f = model.forecasts.get(id);
  const d = diversion.find((x) => x.customerId === id);

  return (
    <Modal open onClose={onClose} title={c.name} wide>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-1 text-sm">
          <div className="text-xs text-slate-500">Consumer no.</div>
          <div className="font-mono">{c.consumerNo}</div>
          <div className="pt-2 text-xs text-slate-500">Address</div>
          <div>{c.address}</div>
          <div className="pt-2 text-xs text-slate-500">Phone</div>
          <div>{c.phone}</div>
          <div className="pt-2 text-xs text-slate-500">Connection since</div>
          <div>{fmtDate(c.joinedOn)}</div>
          <div className="flex flex-wrap gap-2 pt-3">
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => update(id, { kycDone: !c.kycDone })}>
              {c.kycDone ? 'Mark KYC pending' : 'Mark KYC done'}
            </button>
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => update(id, { active: !c.active })}>
              {c.active ? 'Block connection' : 'Unblock'}
            </button>
          </div>
        </div>

        <div className="space-y-3 md:col-span-2">
          {f && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
              <div className="font-medium">Next refill</div>
              <div className="mt-1 text-slate-600 dark:text-slate-300">
                Most likely around <b>{fmtDate(f.expected)}</b> (80% between {fmtDate(f.lo80)} and {fmtDate(f.hi80)}). Chance of booking in the next 7 days:{' '}
                <b>{Math.round(pDue(id, 7) * 100)}%</b>.
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Based on {f.n} past gap{f.n === 1 ? '' : 's'}
                {f.n < 4 ? ', so it leans on similar households' : ''}.
              </div>
            </div>
          )}
          {d && d.score >= 3 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
              <div className="font-medium">Possible commercial use of a domestic connection</div>
              <ul className="mt-1 list-disc pl-5">
                {d.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <div className="mt-1 text-xs opacity-80">Score {d.score.toFixed(1)}. Verify with a home visit before taking any action.</div>
            </div>
          )}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Bookings ({history.length})</h3>
            <button
              className="btn-primary px-2 py-1 text-xs"
              onClick={() => {
                const r = addBooking(id, 1);
                if (r.ok) toast.success(`Booked ${r.booking.id}`);
                else toast.error(r.error);
              }}
            >
              Book refill
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="table">
              <tbody>
                {history.map((b) => (
                  <tr key={b.id}>
                    <td>{fmtDate(b.bookedOn)}</td>
                    <td>
                      {b.qty} x {b.cylinder} kg
                    </td>
                    <td className="tabular-nums">{fmtINR(b.amount)}</td>
                    <td>
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
