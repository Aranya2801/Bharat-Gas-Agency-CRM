import type { Booking, Customer } from '@/types';
import { GST_RATE } from '@/data/settings';

export interface InvoiceLines {
  taxable: number;
  cgst: number;
  sgst: number;
  total: number;
  rate: number;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Refill prices are quoted GST-inclusive, so the taxable value is backed out
 * of the total. Intra-state sale, hence CGST + SGST split equally. Any paisa
 * left over from rounding goes into the taxable value so the lines always add
 * up to the printed total.
 */
export function splitGst(total: number, category: Customer['category']): InvoiceLines {
  const rate = GST_RATE[category];
  const tax = round2(total - total / (1 + rate));
  const cgst = round2(tax / 2);
  const sgst = round2(tax - cgst);
  return { taxable: round2(total - cgst - sgst), cgst, sgst, total: round2(total), rate };
}

export function invoiceNumber(b: Booking): string {
  const ym = b.bookedOn.slice(2, 7).replace('-', '');
  return `INV/${ym}/${b.id.replace(/\D/g, '').slice(-7)}`;
}
