export type CylinderType = '14.2' | '19' | '5';
export type Category = 'domestic' | 'commercial';
export type Scheme = 'regular' | 'pmuy';
export type BookingStatus = 'booked' | 'out_for_delivery' | 'delivered' | 'cancelled';
export type PaymentMode = 'cash' | 'upi' | 'card' | 'online';
export type Role = 'admin' | 'operator' | 'delivery';

export interface Customer {
  id: string;
  consumerNo: string;
  name: string;
  phone: string;
  ward: string;
  address: string;
  lat: number;
  lng: number;
  category: Category;
  scheme: Scheme;
  /** Members declared at KYC. Used to normalise consumption. */
  members: number;
  /** Double-bottle connection (two cylinders at home). */
  dbc: boolean;
  cylinder: CylinderType;
  joinedOn: string;
  kycDone: boolean;
  active: boolean;
}

export interface Booking {
  id: string;
  customerId: string;
  bookedOn: string; // yyyy-mm-dd
  deliveredOn?: string;
  status: BookingStatus;
  cylinder: CylinderType;
  qty: number;
  amount: number;
  payment?: PaymentMode;
  otp?: string;
  agent?: string;
}

export interface StockLevel {
  cylinder: CylinderType;
  full: number;
  empty: number;
  defective: number;
}

export interface StockMove {
  id: string;
  date: string;
  cylinder: CylinderType;
  kind: 'receipt' | 'dispatch' | 'return' | 'defective';
  qty: number;
  note?: string;
}

export interface AgencySettings {
  name: string;
  gstin: string;
  address: string;
  depot: { lat: number; lng: number };
  prices: Record<CylinderType, number>;
  /** cylinders a delivery vehicle can carry in one trip */
  vehicleCapacity: number;
  /** days between placing an indent with the bottling plant and receiving it */
  leadTimeDays: number;
  serviceLevel: number;
  subsidisedQuota: number;
}

export interface User {
  name: string;
  email: string;
  role: Role;
}
