// Delivery trip planning (capacitated VRP, single depot).
//
// Delivery boys at most agencies split the day's slips by locality and then
// ride in whatever order feels right. We compare that-ish baseline (greedy
// nearest neighbour) against Clarke-Wright savings followed by 2-opt, which is
// old (1964) but very hard to beat at this size: 50-150 drops a day, vehicles
// that carry ~20-30 cylinders.

export interface Point {
  lat: number;
  lng: number;
}

export interface Stop extends Point {
  id: string;
  demand: number;
}

export interface Route {
  stops: Stop[];
  load: number;
  km: number;
}

export interface Plan {
  routes: Route[];
  km: number;
  method: string;
}

/** Siliguri roads are far from straight lines; 1.35 is roughly what we see comparing to map distances. */
export const CIRCUITY = 1.35;

export function haversineKm(a: Point, b: Point): number {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const roadKm = (a: Point, b: Point) => CIRCUITY * haversineKm(a, b);

function routeKm(depot: Point, stops: Stop[]): number {
  if (stops.length === 0) return 0;
  let d = roadKm(depot, stops[0]);
  for (let i = 1; i < stops.length; i++) d += roadKm(stops[i - 1], stops[i]);
  return d + roadKm(stops[stops.length - 1], depot);
}

function makePlan(depot: Point, groups: Stop[][], method: string): Plan {
  const routes = groups.map((stops) => ({ stops, load: stops.reduce((s, x) => s + x.demand, 0), km: routeKm(depot, stops) }));
  return { routes, km: routes.reduce((s, r) => s + r.km, 0), method };
}

export function nearestNeighbour(depot: Point, stops: Stop[], capacity: number): Plan {
  const left = new Set(stops);
  const groups: Stop[][] = [];
  while (left.size) {
    const route: Stop[] = [];
    let load = 0;
    let at: Point = depot;
    for (;;) {
      let best: Stop | null = null;
      let bestD = Infinity;
      for (const s of left) {
        if (load + s.demand > capacity) continue;
        const d = roadKm(at, s);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      if (!best) break;
      route.push(best);
      left.delete(best);
      load += best.demand;
      at = best;
    }
    if (route.length === 0) {
      // a single stop bigger than the vehicle; send it alone
      const s = left.values().next().value as Stop;
      route.push(s);
      left.delete(s);
    }
    groups.push(route);
  }
  return makePlan(depot, groups, 'Nearest neighbour');
}

export function clarkeWright(depot: Point, stops: Stop[], capacity: number): Plan {
  const n = stops.length;
  if (n === 0) return { routes: [], km: 0, method: 'Clarke-Wright' };
  const d0 = stops.map((s) => roadKm(depot, s));
  const savings: [number, number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) savings.push([d0[i] + d0[j] - roadKm(stops[i], stops[j]), i, j]);
  savings.sort((a, b) => b[0] - a[0]);

  // each stop starts on its own route; routes stored as index arrays
  const routeOf = new Array<number>(n);
  const routes: (number[] | null)[] = [];
  const load: number[] = [];
  for (let i = 0; i < n; i++) {
    routeOf[i] = i;
    routes.push([i]);
    load.push(stops[i].demand);
  }

  for (const [s, i, j] of savings) {
    if (s <= 0) break;
    const ri = routeOf[i];
    const rj = routeOf[j];
    if (ri === rj) continue;
    const A = routes[ri]!;
    const B = routes[rj]!;
    if (load[ri] + load[rj] > capacity) continue;
    // i and j must both be at an end of their routes
    const iEnd = A[A.length - 1] === i;
    const iStart = A[0] === i;
    const jEnd = B[B.length - 1] === j;
    const jStart = B[0] === j;
    let merged: number[] | null = null;
    if (iEnd && jStart) merged = [...A, ...B];
    else if (jEnd && iStart) merged = [...B, ...A];
    else if (iEnd && jEnd) merged = [...A, ...[...B].reverse()];
    else if (iStart && jStart) merged = [...[...A].reverse(), ...B];
    if (!merged) continue;
    routes[ri] = merged;
    routes[rj] = null;
    load[ri] += load[rj];
    for (const k of B) routeOf[k] = ri;
  }

  const groups = routes.filter((r): r is number[] => r !== null).map((r) => r.map((k) => stops[k]));
  return makePlan(depot, groups, 'Clarke-Wright');
}

/** Plain 2-opt on one route, depot fixed at both ends. */
export function twoOpt(depot: Point, route: Stop[]): Stop[] {
  if (route.length < 4) return route;
  const pts: Point[] = [depot, ...route, depot];
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 200) {
    improved = false;
    for (let i = 1; i < pts.length - 2; i++) {
      for (let k = i + 1; k < pts.length - 1; k++) {
        const delta = roadKm(pts[i - 1], pts[k]) + roadKm(pts[i], pts[k + 1]) - roadKm(pts[i - 1], pts[i]) - roadKm(pts[k], pts[k + 1]);
        if (delta < -1e-9) {
          const seg = pts.slice(i, k + 1).reverse();
          pts.splice(i, k - i + 1, ...seg);
          improved = true;
        }
      }
    }
  }
  return pts.slice(1, -1) as Stop[];
}

export function planDeliveries(depot: Point, stops: Stop[], capacity: number): Plan {
  const cw = clarkeWright(depot, stops, capacity);
  return makePlan(
    depot,
    cw.routes.map((r) => twoOpt(depot, r.stops)),
    'Clarke-Wright + 2-opt'
  );
}
