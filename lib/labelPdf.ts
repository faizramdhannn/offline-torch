import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { fitText, labelGeometry, qrRects, type Measure } from "./labelLayout";

// Modul QR (vektor) per SKU: sama persis untuk pratinjau dan PDF, tajam di resolusi printer berapa pun.
const cache = new Map<string, ReturnType<typeof qrRects>>();
export function qrOf(sku: string) {
  let q = cache.get(sku);
  if (!q) {
    q = qrRects(renderToStaticMarkup(createElement(QRCodeSVG, { value: sku, size: 100, level: "M", marginSize: 0 })));
    cache.set(sku, q);
  }
  return q;
}

export interface PdfLabel { sku: string; item_name: string }
export interface PdfOptions {
  labels: PdfLabel[];
  w: number; // lebar label mm
  h: number; // tinggi label mm
  sheet?: { w: number; h: number; margin: number; cols: number; rows: number }; // kertas lembar; kosong = roll (1 label per halaman)
}

// Menggambar semua label ke dokumen jsPDF. `JsPDF` = konstruktor jsPDF (di-inject supaya modul ini bisa dites di Node).
export function buildLabelPdf(JsPDF: any, o: PdfOptions) {
  const { labels, w, h, sheet } = o;
  const pw = sheet ? sheet.w : w;
  const ph = sheet ? sheet.h : h;
  const orientation = ph > pw ? "portrait" : "landscape";
  const doc = new JsPDF({ orientation, unit: "mm", format: [pw, ph] });
  // Ukuran huruf dihitung dengan metrik PDF sendiri, persis yang dicetak.
  const measure: Measure = (text, pt) => { doc.setFont("helvetica", "bold"); doc.setFontSize(pt); return doc.getTextWidth(text); };
  const g = labelGeometry(w, h);
  const perPage = sheet ? sheet.cols * sheet.rows : 1;

  labels.forEach((item, i) => {
    const slot = i % perPage;
    if (i > 0 && slot === 0) doc.addPage([pw, ph], orientation);
    const ox = sheet ? sheet.margin + (slot % sheet.cols) * w : 0;
    const oy = sheet ? sheet.margin + Math.floor(slot / sheet.cols) * h : 0;

    const { n, rects } = qrOf(item.sku);
    const mod = g.qr / n;
    // Semua modul digambar sebagai SATU path lalu diisi sekali: kotak yang bersebelahan menyatu, tanpa garis celah tipis
    // (yang muncul bila tiap kotak diisi terpisah) sehingga QR tetap terbaca scanner.
    doc.setFillColor(0, 0, 0);
    for (const r of rects) {
      const x = ox + g.qrX + r.x * mod, y = oy + g.qrY + r.y * mod;
      doc.moveTo(x, y).lineTo(x + r.w * mod, y).lineTo(x + r.w * mod, y + mod).lineTo(x, y + mod).close();
    }
    doc.fill();

    const fit = fitText(item.item_name.toUpperCase(), g.textW, g.textH, measure);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(fit.pt);
    doc.setTextColor(0, 0, 0);
    fit.lines.forEach((line, k) => doc.text(line, ox + g.textX, oy + g.pad + fit.baselines[k]));

    if (sheet) { // garis potong tipis hanya di kertas lembar
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.1);
      doc.rect(ox, oy, w, h);
    }
  });
  return doc;
}
