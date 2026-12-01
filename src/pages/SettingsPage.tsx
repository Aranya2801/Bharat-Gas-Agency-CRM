import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useStore } from '@/store';
import { Field, PageHeader } from '@/components/ui';
import type { AgencySettings, CylinderType } from '@/types';

export default function SettingsPage() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const reset = useStore((s) => s.resetDemo);
  const [f, setF] = useState<AgencySettings>(settings);
  useEffect(() => setF(settings), [settings]);

  const num = (v: string) => (v === '' ? 0 : Number(v));
  const setPrice = (c: CylinderType, v: string) => setF({ ...f, prices: { ...f.prices, [c]: num(v) } });

  const save = () => {
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(f.gstin)) return toast.error('GSTIN format looks wrong');
    if (f.serviceLevel <= 0.5 || f.serviceLevel >= 1) return toast.error('Service level should be between 0.5 and 1');
    update(f);
    toast.success('Saved');
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <div className="card space-y-4">
        <h2 className="font-medium">Agency</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Name">
            <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="GSTIN">
            <input className="input font-mono" value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Address (printed on invoices)">
              <input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
            </Field>
          </div>
        </div>

        <h2 className="pt-2 font-medium">Refill prices (incl. GST)</h2>
        <div className="grid grid-cols-3 gap-3">
          {(['14.2', '19', '5'] as CylinderType[]).map((c) => (
            <Field key={c} label={`${c} kg`}>
              <input className="input" type="number" value={f.prices[c]} onChange={(e) => setPrice(c, e.target.value)} />
            </Field>
          ))}
        </div>

        <h2 className="pt-2 font-medium">Planning</h2>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Cylinders per trip">
            <input className="input" type="number" value={f.vehicleCapacity} onChange={(e) => setF({ ...f, vehicleCapacity: num(e.target.value) })} />
          </Field>
          <Field label="Plant lead time (days)">
            <input className="input" type="number" value={f.leadTimeDays} onChange={(e) => setF({ ...f, leadTimeDays: num(e.target.value) })} />
          </Field>
          <Field label="Service level">
            <input className="input" type="number" step="0.01" value={f.serviceLevel} onChange={(e) => setF({ ...f, serviceLevel: num(e.target.value) })} />
          </Field>
          <Field label="Subsidised refills / year">
            <input className="input" type="number" value={f.subsidisedQuota} onChange={(e) => setF({ ...f, subsidisedQuota: num(e.target.value) })} />
          </Field>
        </div>
        <div className="flex justify-end">
          <button className="btn-primary" onClick={save}>
            Save settings
          </button>
        </div>
      </div>

      <div className="card mt-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-medium">Reset demo data</h2>
          <p className="text-sm text-slate-500">Rebuilds the sample book ending today and drops your local changes.</p>
        </div>
        <button
          className="btn-ghost text-red-600"
          onClick={() => {
            if (confirm('Drop all local changes and rebuild the demo data?')) {
              reset();
              toast.success('Demo data rebuilt');
            }
          }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}
