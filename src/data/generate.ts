// Synthetic but realistic data for a mid-sized distributorship in Siliguri.
//
// The consumption model is the same one used in research/simulate.py, so the
// numbers on the Insights page line up with the offline experiments.
//   household burn rate (kg/day) = (0.12 + 0.07 * members) * u_i * season(month)
//   u_i ~ LogNormal(0, 0.25)  -- cooking habits differ a lot between homes
//   season = 1 + 0.12 * cos(2*pi*month/12)  -- more gas in Dec-Feb (bathing water, longer cooking)
// PMUY homes burn roughly half as much and book less regularly. A small share
// of regular domestic connections are "diverters": they pass cylinders on to
// eateries, so they burn 2-3x more and book like clockwork.

import type { Booking, Customer, CylinderType, PaymentMode, StockLevel } from '@/types';
import { addDays, diffDays, monthOf } from '@/lib/dates';
import { rng, type Rng } from '@/lib/stats';
import { DEFAULT_SETTINGS } from './settings';

const WARDS: { name: string; lat: number; lng: number }[] = [
  { name: 'Hakimpara', lat: 26.7186, lng: 88.4256 },
  { name: 'Pradhan Nagar', lat: 26.7302, lng: 88.4148 },
  { name: 'Ashrampara', lat: 26.7139, lng: 88.4314 },
  { name: 'Sevoke Road', lat: 26.7365, lng: 88.4371 },
  { name: 'Deshbandhu Para', lat: 26.7098, lng: 88.4205 },
  { name: 'Babupara', lat: 26.7061, lng: 88.4291 },
  { name: 'Shaktigarh', lat: 26.6993, lng: 88.4379 },
  { name: 'Subhash Pally', lat: 26.7044, lng: 88.4122 },
  { name: 'Bhaktinagar', lat: 26.7429, lng: 88.4489 },
  { name: 'Champasari', lat: 26.7512, lng: 88.4061 },
  { name: 'Matigara', lat: 26.7178, lng: 88.3872 },
  { name: 'Hill Cart Road', lat: 26.7247, lng: 88.4189 },
];

const FIRST = ['Sourav', 'Mitali', 'Arijit', 'Paromita', 'Biswajit', 'Rina', 'Tapas', 'Sutapa', 'Debasish', 'Moumita', 'Rajesh', 'Anita', 'Subrata', 'Priya', 'Gautam', 'Shampa', 'Amit', 'Kakoli', 'Sanjay', 'Rupa', 'Pintu', 'Jhuma', 'Mohammad', 'Rehana', 'Pemba', 'Dolma', 'Rakesh', 'Sunita', 'Bikash', 'Lipika'];
const LAST = ['Ghosh', 'Das', 'Roy', 'Sarkar', 'Paul', 'Saha', 'Chakraborty', 'Bhattacharya', 'Mondal', 'Dey', 'Sharma', 'Agarwal', 'Ali', 'Tamang', 'Rai', 'Barman', 'Sinha', 'Dutta', 'Pal', 'Biswas'];
const SHOPS = ['Annapurna Hotel', 'Maa Tara Sweets', 'Hotel Sonar Bangla', 'Momo Corner', 'New Punjab Dhaba', 'Kalimpong Kitchen', 'Bhojohori Canteen', 'Spice Route Cafe', 'Gupta Bhojanalaya', 'Siliguri Caterers', 'Hotel Mainak Annex', 'Tibetan Kitchen'];

export const SEASON_AMPLITUDE = 0.12;
export const season = (month: number) => 1 + SEASON_AMPLITUDE * Math.cos((2 * Math.PI * month) / 12);

const KG: Record<CylinderType, number> = { '14.2': 14.2, '19': 19, '5': 5 };

export interface Dataset {
  customers: Customer[];
  bookings: Booking[];
  stock: StockLevel[];
  /** ids of simulated diverting connections; only used to score the detector */
  groundTruth: string[];
}

function lognormal(r: Rng, sigma: number) {
  return Math.exp(sigma * r.normal() - (sigma * sigma) / 2);
}

export function generateDataset(today: string, opts: { seed?: number; customers?: number; days?: number } = {}): Dataset {
  const r = rng(opts.seed ?? 2801);
  const n = opts.customers ?? 1500;
  const days = opts.days ?? 540;
  const start = addDays(today, -days);
  const customers: Customer[] = [];
  const bookings: Booking[] = [];
  const groundTruth: string[] = [];
  const pays: PaymentMode[] = ['cash', 'cash', 'cash', 'upi', 'upi', 'online', 'card'];

  for (let i = 0; i < n; i++) {
    const ward = r.pick(WARDS);
    const commercial = r.chance(0.07);
    const pmuy = !commercial && r.chance(0.22);
    const members = commercial ? 1 : Math.min(9, Math.max(1, Math.round(3.8 + 1.4 * r.normal())));
    // most connections are old; ~10% joined during the window
    const joinedOn = r.chance(0.1) ? addDays(start, r.int(30, days - 20)) : addDays(start, -r.int(200, 3000));
    const id = `C${String(i + 1).padStart(4, '0')}`;
    const cylinder: CylinderType = commercial ? '19' : r.chance(0.03) ? '5' : '14.2';
    const name = commercial ? `${r.pick(SHOPS)} (${ward.name})` : `${r.pick(FIRST)} ${r.pick(LAST)}`;

    const c: Customer = {
      id,
      consumerNo: `${commercial ? '2' : '1'}0${String(731000 + i * 7 + r.int(0, 6))}`,
      name,
      phone: `9${r.int(100000000, 999999999)}`,
      ward: ward.name,
      address: `${r.int(1, 220)}, ${r.pick(['Lane', 'Road', 'Bylane', 'Sarani'])} ${r.int(1, 14)}, ${ward.name}, Siliguri`,
      lat: ward.lat + 0.006 * r.normal(),
      lng: ward.lng + 0.006 * r.normal(),
      category: commercial ? 'commercial' : 'domestic',
      scheme: pmuy ? 'pmuy' : 'regular',
      members,
      dbc: !pmuy && !commercial && r.chance(0.55),
      cylinder,
      joinedOn,
      kycDone: r.chance(0.93),
      active: true,
    };
    customers.push(c);

    const diverter = !commercial && !pmuy && cylinder === '14.2' && r.chance(0.05);
    if (diverter) groundTruth.push(id);

    let rate: number; // kg/day
    let noise: number;
    if (commercial) {
      rate = 1.5 + 4 * r.next();
      noise = 0.18;
    } else {
      rate = (0.12 + 0.07 * members) * lognormal(r, 0.25);
      noise = 0.14;
      if (pmuy) {
        rate *= 0.5;
        noise = 0.28;
      }
      if (diverter) {
        rate *= 1.9 + 1.1 * r.next();
        noise = 0.06;
      }
    }
    if (cylinder === '5') rate *= 0.45;

    let t = diffDays(joinedOn, start) > 0 ? joinedOn : addDays(start, -r.int(0, 30));
    // first booking somewhere inside the first interval
    const firstGap = (KG[cylinder] / rate) * r.next();
    t = addDays(t, firstGap);
    let k = 0;
    while (diffDays(t, today) <= 0) {
      const qty = commercial ? r.int(1, 4) : 1;
      const age = diffDays(today, t);
      if (diffDays(t, start) >= 0) {
        k++;
        const cancelled = r.chance(0.015);
        let status: Booking['status'] = cancelled ? 'cancelled' : 'delivered';
        if (!cancelled && age <= 1) status = 'booked';
        else if (!cancelled && age === 2) status = r.chance(0.5) ? 'out_for_delivery' : 'booked';
        const lag = r.chance(0.6) ? 1 : r.chance(0.7) ? 2 : 3;
        bookings.push({
          id: `B${id.slice(1)}-${String(k).padStart(3, '0')}`,
          customerId: id,
          bookedOn: t,
          deliveredOn: status === 'delivered' ? addDays(t, Math.min(lag, age)) : undefined,
          status,
          cylinder,
          qty,
          amount: DEFAULT_SETTINGS.prices[cylinder] * qty,
          payment: status === 'delivered' ? r.pick(pays) : undefined,
          otp: status === 'out_for_delivery' ? String(r.int(1000, 9999)) : undefined,
        });
        if (cancelled) {
          // customer usually re-books within a couple of days
          t = addDays(t, r.int(1, 3));
          continue;
        }
      }
      const dailyRate = rate * season(monthOf(t));
      t = addDays(t, Math.max(4, ((KG[cylinder] * qty) / dailyRate) * lognormal(r, noise)));
    }
  }

  bookings.sort((a, b) => (a.bookedOn < b.bookedOn ? -1 : a.bookedOn > b.bookedOn ? 1 : a.id < b.id ? -1 : 1));

  const stock: StockLevel[] = [
    { cylinder: '14.2', full: 612, empty: 418, defective: 9 },
    { cylinder: '19', full: 168, empty: 95, defective: 2 },
    { cylinder: '5', full: 38, empty: 12, defective: 0 },
  ];

  return { customers, bookings, stock, groundTruth };
}
