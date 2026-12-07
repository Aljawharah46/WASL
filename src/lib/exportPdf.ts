import { capturePassport } from '../components/case/CasePassport';

/** Capture an on-screen element (Arabic text included) as a one-page PDF. */
export async function exportPdf(el: HTMLElement, file: string) {
  const [canvas, { jsPDF }] = await Promise.all([capturePassport(el), import('jspdf')]);
  const w = canvas.width / 2, h = canvas.height / 2;
  const doc = new jsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'px', format: [w + 48, h + 48], hotfixes: ['px_scaling'] });
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', 24, 24, w, h);
  doc.save(file);
}

/** Download rows as a UTF-8 CSV (with BOM so Excel shows Arabic correctly). */
export function downloadCsv(rows: (string | number)[][], file: string) {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: file });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
