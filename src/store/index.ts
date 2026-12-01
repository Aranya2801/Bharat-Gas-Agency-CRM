import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AgencySettings, Booking, Customer, CylinderType, PaymentMode, StockLevel, StockMove, User } from '@/types';
import { generateDataset } from '@/data/generate';
import { DEFAULT_SETTINGS } from '@/data/settings';
import { diffDays, todayISO } from '@/lib/dates';

// The demo book (1,500 connections, ~22k bookings) is regenerated from a fixed
// seed on every load, and only what the user changes is saved. Storing the
// whole thing would blow through the 5 MB localStorage limit.
interface Overlay {
  addedCustomers: Customer[];
  addedBookings: Booking[];
  customerPatch: Record<string, Partial<Customer>>;
  bookingPatch: Record<string, Partial<Booking>>;
}

const emptyOverlay = (): Overlay => ({ addedCustomers: [], addedBookings: [], customerPatch: {}, bookingPatch: {} });

const DEMO_USERS: (User & { password: string })[] = [
  { name: 'Aranya Ghosh', email: 'admin@bharatgas.in', password: 'admin123', role: 'admin' },
  { name: 'Mitali Saha', email: 'operator@bharatgas.in', password: 'operator123', role: 'operator' },
  { name: 'Pintu Barman', email: 'agent@bharatgas.in', password: 'agent123', role: 'delivery' },
];
export const demoUsers = DEMO_USERS.map(({ password: _p, ...u }) => ({ ...u, hint: _p }));

interface State {
  anchor: string;
  overlay: Overlay;
  stock: StockLevel[];
  moves: StockMove[];
  settings: AgencySettings;
  user: User | null;
  dark: boolean;

  // derived, rebuilt after every change
  customers: Customer[];
  bookings: Booking[];
  groundTruth: string[];

  login: (email: string, password: string) => boolean;
  logout: () => void;
  toggleDark: () => void;
  addCustomer: (c: Omit<Customer, 'id' | 'consumerNo' | 'active'>) => Customer;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  addBooking: (customerId: string, qty: number) => { ok: true; booking: Booking } | { ok: false; error: string };
  dispatch: (ids: string[], agent: string) => void;
  deliver: (id: string, otp: string, payment: PaymentMode) => { ok: boolean; error?: string };
  cancel: (id: string) => void;
  adjustStock: (cylinder: CylinderType, kind: StockMove['kind'], qty: number, note?: string) => void;
  updateSettings: (patch: Partial<AgencySettings>) => void;
  resetDemo: () => void;
}

let cache: { anchor: string; data: ReturnType<typeof generateDataset> } | null = null;

function build(anchor: string, o: Overlay) {
  if (cache?.anchor !== anchor) cache = { anchor, data: generateDataset(anchor) };
  const base = cache.data;
  const customers = base.customers.map((c) => (o.customerPatch[c.id] ? { ...c, ...o.customerPatch[c.id] } : c)).concat(o.addedCustomers);
  const bookings = base.bookings.concat(o.addedBookings).map((b) => (o.bookingPatch[b.id] ? { ...b, ...o.bookingPatch[b.id] } : b));
  return { customers, bookings, groundTruth: base.groundTruth, baseStock: base.stock };
}

const otp = () => String(1000 + Math.floor(Math.random() * 9000));

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const anchor = todayISO();
      const init = build(anchor, emptyOverlay());
      const rebuild = (o: Overlay) => {
        const { customers, bookings } = build(get().anchor, o);
        set({ overlay: o, customers, bookings });
      };
      const patchBooking = (id: string, p: Partial<Booking>) => {
        const o = get().overlay;
        const added = o.addedBookings.findIndex((b) => b.id === id);
        if (added >= 0) {
          const addedBookings = [...o.addedBookings];
          addedBookings[added] = { ...addedBookings[added], ...p };
          rebuild({ ...o, addedBookings });
        } else {
          rebuild({ ...o, bookingPatch: { ...o.bookingPatch, [id]: { ...o.bookingPatch[id], ...p } } });
        }
      };
      const moveStock = (cylinder: CylinderType, kind: StockMove['kind'], qty: number, note?: string) => {
        const stock = get().stock.map((s) => {
          if (s.cylinder !== cylinder) return s;
          switch (kind) {
            case 'receipt': // full in from plant, empties go back on the same truck
              return { ...s, full: s.full + qty, empty: Math.max(0, s.empty - qty) };
            case 'dispatch':
              return { ...s, full: s.full - qty, empty: s.empty + qty };
            case 'return':
              return { ...s, full: s.full + qty };
            case 'defective':
              return { ...s, full: s.full - qty, defective: s.defective + qty };
          }
        });
        const move: StockMove = { id: `M${Date.now()}${Math.floor(Math.random() * 100)}`, date: todayISO(), cylinder, kind, qty, note };
        set({ stock, moves: [move, ...get().moves].slice(0, 500) });
      };

      return {
        anchor,
        overlay: emptyOverlay(),
        stock: init.baseStock,
        moves: [],
        settings: DEFAULT_SETTINGS,
        user: null,
        dark: false,
        customers: init.customers,
        bookings: init.bookings,
        groundTruth: init.groundTruth,

        login: (email, password) => {
          const u = DEMO_USERS.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
          if (!u) return false;
          set({ user: { name: u.name, email: u.email, role: u.role } });
          return true;
        },
        logout: () => set({ user: null }),
        toggleDark: () => set({ dark: !get().dark }),

        addCustomer: (data) => {
          const o = get().overlay;
          const n = get().customers.length + 1;
          const c: Customer = {
            ...data,
            id: `C${String(n).padStart(4, '0')}`,
            consumerNo: `${data.category === 'commercial' ? '2' : '1'}0${731000 + n * 7}`,
            active: true,
          };
          rebuild({ ...o, addedCustomers: [...o.addedCustomers, c] });
          return c;
        },
        updateCustomer: (id, patch) => {
          const o = get().overlay;
          if (o.addedCustomers.some((c) => c.id === id)) {
            rebuild({ ...o, addedCustomers: o.addedCustomers.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
          } else {
            rebuild({ ...o, customerPatch: { ...o.customerPatch, [id]: { ...o.customerPatch[id], ...patch } } });
          }
        },

        addBooking: (customerId, qty) => {
          const { customers, bookings, settings, overlay } = get();
          const c = customers.find((x) => x.id === customerId);
          if (!c) return { ok: false, error: 'Customer not found' };
          if (!c.active) return { ok: false, error: 'Connection is blocked' };
          if (!c.kycDone) return { ok: false, error: 'KYC pending. Collect documents before booking.' };
          if (c.category === 'domestic' && qty > 1) return { ok: false, error: 'Domestic bookings are one cylinder at a time' };
          const today = todayISO();
          const open = bookings.find((b) => b.customerId === c.id && (b.status === 'booked' || b.status === 'out_for_delivery'));
          if (open) return { ok: false, error: `Booking ${open.id} is still open` };
          // single-cylinder homes must wait; DBC homes have the spare
          const last = bookings.filter((b) => b.customerId === c.id && b.status === 'delivered').at(-1);
          const minGap = c.category === 'commercial' ? 0 : c.dbc ? 7 : 15;
          if (last && diffDays(today, last.bookedOn) < minGap)
            return { ok: false, error: `Last refill was on ${last.bookedOn}. Minimum gap for this connection is ${minGap} days.` };
          const b: Booking = {
            id: `B${Date.now().toString().slice(-8)}`,
            customerId: c.id,
            bookedOn: today,
            status: 'booked',
            cylinder: c.cylinder,
            qty,
            amount: settings.prices[c.cylinder] * qty,
          };
          rebuild({ ...overlay, addedBookings: [...overlay.addedBookings, b] });
          return { ok: true, booking: b };
        },

        dispatch: (ids, agent) => {
          const o = get().overlay;
          const set_ = new Set(ids);
          const addedBookings = o.addedBookings.map((b) => (set_.has(b.id) && b.status === 'booked' ? { ...b, status: 'out_for_delivery' as const, otp: otp(), agent } : b));
          const bookingPatch = { ...o.bookingPatch };
          for (const b of get().bookings) {
            if (!set_.has(b.id) || b.status !== 'booked' || o.addedBookings.some((x) => x.id === b.id)) continue;
            bookingPatch[b.id] = { ...bookingPatch[b.id], status: 'out_for_delivery', otp: otp(), agent };
          }
          rebuild({ ...o, addedBookings, bookingPatch });
        },

        deliver: (id, code, payment) => {
          const b = get().bookings.find((x) => x.id === id);
          if (!b) return { ok: false, error: 'Booking not found' };
          if (b.status !== 'out_for_delivery') return { ok: false, error: 'Booking is not out for delivery' };
          if (b.otp && b.otp !== code.trim()) return { ok: false, error: 'OTP does not match' };
          patchBooking(id, { status: 'delivered', deliveredOn: todayISO(), payment });
          moveStock(b.cylinder, 'dispatch', b.qty, `Delivered ${b.id}`);
          return { ok: true };
        },

        cancel: (id) => patchBooking(id, { status: 'cancelled' }),
        adjustStock: moveStock,
        updateSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

        resetDemo: () => {
          const a = todayISO();
          const d = build(a, emptyOverlay());
          set({ anchor: a, overlay: emptyOverlay(), stock: d.baseStock, moves: [], customers: d.customers, bookings: d.bookings, groundTruth: d.groundTruth, settings: DEFAULT_SETTINGS });
        },
      };
    },
    {
      name: 'bgcrm-v2',
      partialize: (s) => ({ anchor: s.anchor, overlay: s.overlay, stock: s.stock, moves: s.moves, settings: s.settings, user: s.user, dark: s.dark }),
      // rebuild the derived arrays from the saved overlay (runs synchronously on load)
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        const merged = { ...current, ...p };
        const d = build(merged.anchor, merged.overlay ?? emptyOverlay());
        return { ...merged, customers: d.customers, bookings: d.bookings, groundTruth: d.groundTruth };
      },
    }
  )
);
