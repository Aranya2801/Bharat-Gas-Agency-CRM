import type { AgencySettings } from '@/types';

// Prices are the retail (GST-inclusive) refill prices. They change on the 1st
// of most months, so they live in Settings rather than in code.
export const DEFAULT_SETTINGS: AgencySettings = {
  name: 'Ghosh Gas Service',
  gstin: '19ABCDE1234F1Z5',
  address: 'Ward 14, Hakimpara, Siliguri, West Bengal 734001',
  depot: { lat: 26.7213, lng: 88.4227 },
  prices: { '14.2': 929, '19': 1789, '5': 342 },
  vehicleCapacity: 24,
  leadTimeDays: 2,
  serviceLevel: 0.95,
  subsidisedQuota: 12,
};

// GST on LPG: 5% for domestic cylinders, 18% for commercial (non-domestic).
export const GST_RATE = { domestic: 0.05, commercial: 0.18 } as const;
