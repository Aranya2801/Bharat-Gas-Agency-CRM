// Dumps the simulated book to CSV so the Python experiments in research/ use
// exactly the same data the app shows.
//   npm run export-data            -> seeds 1..5
//   npm run export-data -- 7 8     -> just those seeds
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateDataset } from '../src/data/generate';
import { toCsv } from '../src/lib/csv';

const ASOF = '2026-11-30';
const seeds = process.argv.slice(2).map(Number);
const list = seeds.length ? seeds : [1, 2, 3, 4, 5];

for (const seed of list) {
  const d = generateDataset(ASOF, { seed });
  const dir = join('research', 'data', `seed_${seed}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'customers.csv'), toCsv(d.customers as unknown as Record<string, unknown>[]));
  writeFileSync(join(dir, 'bookings.csv'), toCsv(d.bookings as unknown as Record<string, unknown>[]));
  writeFileSync(join(dir, 'diverters.csv'), toCsv(d.groundTruth.map((id) => ({ customerId: id }))));
  console.log(`seed ${seed}: ${d.customers.length} customers, ${d.bookings.length} bookings, ${d.groundTruth.length} diverters`);
}
