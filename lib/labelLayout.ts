// Tata letak label barcode ala BarTender: QR kotak di kiri, nama produk di kanan (logika murni, ukuran dalam mm).
// Dipakai pratinjau (SVG) dan PDF (jsPDF) sehingga keduanya persis sama.
export const PT_MM = 25.4 / 72; // 1 pt = 0.3528 mm
export const LINE_FACTOR = 1.15; // jarak antarbaris = 1,15 × ukuran huruf

export interface Geometry { pad: number; qr: number; qrX: number; qrY: number; textX: number; textW: number; textH: number }
export function labelGeometry(w: number, h: number): Geometry {
  const pad = Math.min(2, h * 0.08);
  const qr = Math.max(4, h - 2 * pad);
  const gap = Math.min(2, w * 0.04);
  const textX = pad + qr + gap;
  return { pad, qr, qrX: pad, qrY: (h - qr) / 2, textX, textW: Math.max(1, w - textX - pad - 0.3), textH: h - 2 * pad };
}

export type Measure = (text: string, pt: number) => number; // lebar teks dalam mm

// Pecah kata menjadi baris selebar maxW; kata yang lebih panjang dari satu baris dipotong per huruf.
export function wrapText(text: string, maxW: number, pt: number, measure: Measure): string[] {
  const lines: string[] = [];
  let cur = "";
  const push = () => { if (cur) lines.push(cur); cur = ""; };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (measure(word, pt) > maxW) {
      push();
      for (const ch of word) {
        if (cur && measure(cur + ch, pt) > maxW) push();
        cur += ch;
      }
      continue;
    }
    if (cur && measure(`${cur} ${word}`, pt) > maxW) push();
    cur = cur ? `${cur} ${word}` : word;
  }
  push();
  return lines;
}

export interface FittedText { pt: number; lines: string[]; lineH: number; baselines: number[] }
// Huruf terbesar (≤ maxPt) yang membuat seluruh nama muat di kotak; bila tetap tidak muat pada minPt, baris terakhir dipotong "…".
export function fitText(text: string, boxW: number, boxH: number, measure: Measure, maxPt = 11, minPt = 4.5): FittedText {
  const build = (pt: number, lines: string[]): FittedText => {
    const lineH = pt * PT_MM * LINE_FACTOR;
    const top = (boxH - lines.length * lineH) / 2;
    return { pt, lines, lineH, baselines: lines.map((_, i) => top + i * lineH + pt * PT_MM * 0.8) };
  };
  for (let pt = maxPt; pt >= minPt - 1e-9; pt -= 0.25) {
    const lines = wrapText(text, boxW, pt, measure);
    if (lines.length * pt * PT_MM * LINE_FACTOR <= boxH + 1e-9) return build(pt, lines);
  }
  const maxLines = Math.max(1, Math.floor(boxH / (minPt * PT_MM * LINE_FACTOR)));
  const lines = wrapText(text, boxW, minPt, measure).slice(0, maxLines);
  let last = lines[lines.length - 1] || "";
  while (last && measure(`${last}…`, minPt) > boxW) last = last.slice(0, -1);
  if (lines.length) lines[lines.length - 1] = `${last.trimEnd()}…`;
  return build(minPt, lines);
}

// Modul gelap QR dari keluaran QRCodeSVG (qrcode.react v4): path "M x y h<w> v1 H x z" per runtun modul.
export function qrRects(svg: string): { n: number; rects: { x: number; y: number; w: number }[] } {
  const n = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1] || 0);
  const d = /fill="#000000" d="([^"]+)"/.exec(svg)?.[1] || "";
  const rects: { x: number; y: number; w: number }[] = [];
  for (const m of d.matchAll(/M(\d+)[ ,](\d+)\s?h(\d+)v1H\d+z/g)) rects.push({ x: +m[1], y: +m[2], w: +m[3] });
  return { n, rects };
}
