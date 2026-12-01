import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AgencySettings, Booking, Customer } from '@/types';
import { invoiceNumber, splitGst } from './billing';
import { fmtDate } from './dates';

// jsPDF's built-in fonts have no rupee glyph, so amounts print as "Rs."
const rs = (n: number) => 'Rs. ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function invoicePdf(b: Booking, c: Customer, s: AgencySettings) {
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  const lines = splitGst(b.amount, c.category);
  const w = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold').setFontSize(13).text(s.name, 10, 14);
  doc.setFont('helvetica', 'normal').setFontSize(8).text(['Distributor: Bharat Gas (BPCL)', s.address, `GSTIN: ${s.gstin}`], 10, 19);
  doc.setFont('helvetica', 'bold').setFontSize(11).text('TAX INVOICE', w - 10, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(8).text([invoiceNumber(b), `Date: ${fmtDate(b.deliveredOn ?? b.bookedOn)}`, `Booking: ${b.id}`], w - 10, 19, { align: 'right' });

  doc.setDrawColor(220).line(10, 33, w - 10, 33);
  doc.setFontSize(8).text(['Bill to:', c.name, `Consumer no. ${c.consumerNo}`, c.address, `Ph: ${c.phone}`], 10, 38);

  autoTable(doc, {
    startY: 60,
    head: [['Item', 'HSN', 'Qty', 'Rate', 'Amount']],
    body: [[`LPG refill ${b.cylinder} kg (${c.category})`, '27111900', String(b.qty), rs(lines.taxable / b.qty), rs(lines.taxable)]],
    styles: { fontSize: 8 },
    headStyles: { fillColor: [234, 88, 12] },
    margin: { left: 10, right: 10 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const y = (doc as any).lastAutoTable.finalY + 4;
  const pct = (lines.rate * 50).toFixed(1);
  const rows: [string, string][] = [
    ['Taxable value', rs(lines.taxable)],
    [`CGST @ ${pct}%`, rs(lines.cgst)],
    [`SGST @ ${pct}%`, rs(lines.sgst)],
    ['Total', rs(lines.total)],
  ];
  rows.forEach(([k, v], i) => {
    if (i === rows.length - 1) doc.setFont('helvetica', 'bold');
    doc.text(k, w - 60, y + i * 5);
    doc.text(v, w - 10, y + i * 5, { align: 'right' });
  });
  doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(120);
  doc.text(`Paid by ${b.payment ?? '-'}. Check the seal and weight before accepting the cylinder.`, 10, y + 28);
  doc.text('Emergency (LPG leak): 1906', 10, y + 32);
  doc.save(`${invoiceNumber(b).replace(/\//g, '-')}.pdf`);
}
