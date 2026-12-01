import { clarkeWright, haversineKm, nearestNeighbour, planDeliveries, twoOpt, type Stop } from '@/lib/routing';
import { rng } from '@/lib/stats';

const depot = { lat: 26.7213, lng: 88.4227 };

function randomStops(n: number, seed: number): Stop[] {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => ({
    id: String(i),
    lat: depot.lat + 0.03 * (r.next() - 0.5),
    lng: depot.lng + 0.03 * (r.next() - 0.5),
    demand: r.int(1, 3),
  }));
}

it('haversine: Siliguri to Darjeeling is about 50 km as the crow flies', () => {
  expect(haversineKm(depot, { lat: 27.041, lng: 88.2663 })).toBeGreaterThan(35);
  expect(haversineKm(depot, { lat: 27.041, lng: 88.2663 })).toBeLessThan(45);
});

describe('planners', () => {
  const stops = randomStops(60, 3);

  it('every stop is visited exactly once and capacity holds', () => {
    for (const plan of [nearestNeighbour(depot, stops, 20), clarkeWright(depot, stops, 20), planDeliveries(depot, stops, 20)]) {
      const ids = plan.routes.flatMap((r) => r.stops.map((s) => s.id)).sort();
      expect(ids).toEqual(stops.map((s) => s.id).sort());
      for (const r of plan.routes) expect(r.load).toBeLessThanOrEqual(20);
    }
  });

  it('savings + 2-opt is shorter than nearest neighbour on random days', () => {
    let wins = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = randomStops(50, seed);
      if (planDeliveries(depot, s, 24).km < nearestNeighbour(depot, s, 24).km) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(17);
  });

  it('2-opt never makes a route longer', () => {
    const route = clarkeWright(depot, stops, 1000).routes[0];
    const better = twoOpt(depot, route.stops);
    const len = (rs: Stop[]) => planDeliveries(depot, rs, 1000).km;
    expect(len(better)).toBeLessThanOrEqual(len(route.stops) + 1e-9);
  });
});
