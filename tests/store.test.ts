import { useStore } from '@/store';

const s = () => useStore.getState();

describe('booking rules', () => {
  beforeEach(() => {
    localStorage.clear();
    s().resetDemo();
  });

  it('rejects bookings for connections with KYC pending', () => {
    const c = s().customers.find((x) => !x.kycDone)!;
    const r = s().addBooking(c.id, 1);
    expect(r.ok).toBe(false);
  });

  it('domestic connections get one cylinder per booking', () => {
    const c = s().addCustomer({ name: 'Test Home', phone: '9000000001', ward: 'Hakimpara', address: '1, Lane 1, Hakimpara', lat: 26.72, lng: 88.42, category: 'domestic', scheme: 'regular', members: 4, dbc: false, cylinder: '14.2', joinedOn: '2026-01-01', kycDone: true });
    expect(s().addBooking(c.id, 2).ok).toBe(false);
    expect(s().addBooking(c.id, 1).ok).toBe(true);
    // second booking while the first is still open
    expect(s().addBooking(c.id, 1).ok).toBe(false);
  });

  it('dispatch then deliver needs the right OTP and moves stock', () => {
    const c = s().addCustomer({ name: 'Hotel Test', phone: '9000000002', ward: 'Babupara', address: '2, Road 1, Babupara', lat: 26.7, lng: 88.43, category: 'commercial', scheme: 'regular', members: 1, dbc: false, cylinder: '19', joinedOn: '2026-01-01', kycDone: true });
    const r = s().addBooking(c.id, 3);
    if (!r.ok) throw new Error(r.error);
    s().dispatch([r.booking.id], 'Raju Tamang');
    const b = s().bookings.find((x) => x.id === r.booking.id)!;
    expect(b.status).toBe('out_for_delivery');
    expect(s().deliver(b.id, 'xxxx', 'cash').ok).toBe(false);
    const full = s().stock.find((x) => x.cylinder === '19')!.full;
    expect(s().deliver(b.id, b.otp!, 'upi').ok).toBe(true);
    expect(s().stock.find((x) => x.cylinder === '19')!.full).toBe(full - 3);
  });
});
