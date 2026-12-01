import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Plus, Search } from 'lucide-react';
import { useStore } from '@/store';
import { addDays, fmtDate, fmtINR, todayISO } from '@/lib/dates';
import { downloadCsv } from '@/lib/csv';
import { Field, Modal, PageHeader, Pager, StatusBadge } from '@/components/ui';
import type { Booking, BookingStatus, PaymentMode } from '@/types';

const PAGE = 30;

export default function BookingsPage() {
  const bookings = useStore((s) => s.bookings);
  const customers = useStore((s) => s.customers);
  const settings = useStore((s) => s.settings);
  const role = useStore((s) => s.user!.role);
  const cancel = useStore((s) => s.cancel);
  const [status, setStatus] = useState<BookingStatus | ''>(
    role === 'delivery' ? 'out_for_delivery' : ''
  );
  const [range, setRange] = useState(7);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [delivering, setDelivering] = useState<Booking | null>(null);

  const cmap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const today = todayISO();

  const rows = useMemo(() => {
    const from = range ? addDays(today, -range + 1) : '';
    const s = q.trim().toLowerCase();
    const out: Booking[] = [];
    for (let i = bookings.length - 1; i >= 0; i--) {
      const b = bookings[i];
      // open bookings always show, whatever the date filter
      const open = b.status === 'booked' || b.status === 'out_for_delivery';
      if (!open && from && b.bookedOn < from) continue;
      if (status && b.status !== status) continue;
      if (s) {
        const c = cmap.get(b.customerId);
        if (!(
          b.id.toLowerCase().includes(s) ||
          c?.name.toLowerCase().includes(s) ||
          c?.consumerNo.includes(s)
        ))
          continue;
      }
      out.push(b);
    }
    return out;
  }, [bookings, status, range, q, cmap, today]);

  const pages = Math.ceil(rows.length / PAGE);
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div>
      <PageHeader
        title="Bookings"
        sub={`${rows.length} shown`}
        actions={
          <>
            <button
              className="btn-ghost"
              onClick={() =>
                downloadCsv(
                  `bookings-${today}.csv`,
                  rows.map((b) => ({
                    ...b,
                    consumerNo: cmap.get(b.customerId)?.consumerNo,
                    name: cmap.get(b.customerId)?.name,
                  }))
                )
              }
            >
              Export CSV
            </button>
            {role !== 'delivery' && (
              <button className="btn-primary" onClick={() => setNewOpen(true)}>
                <Plus size={16} /> New booking
              </button>
            )}
          </>
        }
      />

      <div className="card mb-3 flex flex-wrap gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            className="input pl-8"
            placeholder="Booking id, name or consumer no."
            value={q}
            onChange={(e) => (setQ(e.target.value), setPage(0))}
          />
        </div>
        <select
          className="input w-auto"
          value={status}
          onChange={(e) => (setStatus(e.target.value as BookingStatus | ''), setPage(0))}
        >
          <option value="">All statuses</option>
          <option value="booked">Booked</option>
          <option value="out_for_delivery">Out for delivery</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          className="input w-auto"
          value={range}
          onChange={(e) => (setRange(Number(e.target.value)), setPage(0))}
        >
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={0}>Everything</option>
        </select>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Booking</th>
              <th>Customer</th>
              <th>Item</th>
              <th>Amount</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((b) => {
              const c = cmap.get(b.customerId);
              return (
                <tr key={b.id}>
                  <td>
                    <div className="font-mono text-xs">{b.id}</div>
                    <div className="text-xs text-slate-500">{fmtDate(b.bookedOn)}</div>
                  </td>
                  <td>
                    <div>{c?.name}</div>
                    <div className="text-xs text-slate-500">{c?.ward}</div>
                  </td>
                  <td>
                    {b.qty} x {b.cylinder} kg
                  </td>
                  <td className="tabular-nums">{fmtINR(b.amount)}</td>
                  <td>
                    <StatusBadge status={b.status} />
                    {b.agent && b.status === 'out_for_delivery' && (
                      <div className="mt-0.5 text-xs text-slate-500">{b.agent}</div>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {b.status === 'out_for_delivery' && (
                      <button
                        className="btn-primary px-2 py-1 text-xs"
                        onClick={() => setDelivering(b)}
                      >
                        Deliver
                      </button>
                    )}
                    {b.status === 'booked' && role !== 'delivery' && (
                      <button
                        className="btn-ghost px-2 py-1 text-xs"
                        onClick={() => {
                          if (confirm(`Cancel booking ${b.id}?`)) cancel(b.id);
                        }}
                      >
                        Cancel
                      </button>
                    )}
                    {b.status === 'delivered' && c && (
                      <button
                        className="btn-ghost px-2 py-1 text-xs"
                        onClick={() =>
                          import('@/lib/invoice')
                            .then((m) => m.invoicePdf(b, c, settings))
                            .catch(() => toast.error('Could not create the PDF'))
                        }
                        title="Download invoice"
                      >
                        <FileText size={14} /> Invoice
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={pages} onPage={setPage} />

      <NewBooking open={newOpen} onClose={() => setNewOpen(false)} />
      {delivering && <DeliverDialog booking={delivering} onClose={() => setDelivering(null)} />}
    </div>
  );
}

function NewBooking({ open, onClose }: { open: boolean; onClose: () => void }) {
  const customers = useStore((s) => s.customers);
  const addBooking = useStore((s) => s.addBooking);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [qty, setQty] = useState(1);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return customers
      .filter(
        (c) => c.name.toLowerCase().includes(s) || c.consumerNo.includes(s) || c.phone.includes(s)
      )
      .slice(0, 8);
  }, [q, customers]);
  const c = customers.find((x) => x.id === picked);

  const submit = () => {
    if (!picked) return;
    const r = addBooking(picked, qty);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success(`Booked ${r.booking.id}`);
    setQ('');
    setPicked(null);
    setQty(1);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="New booking">
      <Field label="Find customer">
        <input
          className="input"
          autoFocus
          placeholder="Type name, consumer no. or phone"
          value={q}
          onChange={(e) => (setQ(e.target.value), setPicked(null))}
        />
      </Field>
      {!picked && matches.length > 0 && (
        <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
          {matches.map((m) => (
            <li key={m.id}>
              <button
                className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                onClick={() => (setPicked(m.id), setQ(m.name))}
              >
                {m.name}{' '}
                <span className="text-xs text-slate-500">
                  {m.consumerNo} · {m.ward}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {c && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="label">Cylinder</div>
            {c.cylinder} kg {c.category}
          </div>
          <Field label="Quantity">
            <input
              className="input"
              type="number"
              min={1}
              max={c.category === 'commercial' ? 10 : 1}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
              disabled={c.category !== 'commercial'}
            />
          </Field>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>
          Close
        </button>
        <button className="btn-primary" disabled={!picked} onClick={submit}>
          Book
        </button>
      </div>
    </Modal>
  );
}

function DeliverDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const deliver = useStore((s) => s.deliver);
  const [otp, setOtp] = useState('');
  const [pay, setPay] = useState<PaymentMode>('cash');
  const submit = () => {
    const r = deliver(booking.id, otp, pay);
    if (!r.ok) return toast.error(r.error ?? 'Failed');
    toast.success('Marked delivered');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Deliver ${booking.id}`}>
      <p className="mb-3 text-sm text-slate-500">
        Ask the customer for the 4-digit delivery code sent to their phone.
      </p>
      {/* the demo has no SMS gateway, so show the code to whoever is testing */}
      <p className="mb-3 rounded bg-slate-100 px-2 py-1 text-xs text-slate-500 dark:bg-slate-800">
        Demo: code is {booking.otp}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Delivery code">
          <input
            className="input tracking-widest"
            inputMode="numeric"
            maxLength={4}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Field label="Payment">
          <select
            className="input"
            value={pay}
            onChange={(e) => setPay(e.target.value as PaymentMode)}
          >
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="online">Paid online</option>
          </select>
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={submit} disabled={otp.length !== 4}>
          Confirm delivery
        </button>
      </div>
    </Modal>
  );
}
