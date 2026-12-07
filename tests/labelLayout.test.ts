import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { fitText, labelGeometry, qrRects, wrapText, PT_MM } from "@/lib/labelLayout";

const measure = (s: string, pt: number) => s.length * pt * PT_MM * 0.55; // lebar tetap per huruf

describe("label barcode (QR kiri, nama kanan)", () => {
  it("geometri 50×25: QR kotak penuh tinggi di kiri, teks di kanannya", () => {
    const g = labelGeometry(50, 25);
    expect(g.qr).toBeCloseTo(21, 5);
    expect(g.qrY).toBeCloseTo(2, 5);
    expect(g.textX).toBeGreaterThan(g.qrX + g.qr);
    expect(g.textX + g.textW).toBeLessThanOrEqual(50);
  });
  it("teks tidak pernah melebihi kotak (lebar dan tinggi)", () => {
    const g = labelGeometry(50, 25);
    for (const name of ["KAOS POLOS", "Sepatu Lari Pria Ultraboost Light Running Shoes Black Edition Size 42", "Supercalifragilisticexpialidocious"]) {
      const f = fitText(name, g.textW, g.textH, measure);
      expect(f.lines.every((l) => measure(l, f.pt) <= g.textW + 1e-6)).toBe(true);
      expect(f.lines.length * f.lineH).toBeLessThanOrEqual(g.textH + 1e-6);
      expect(f.baselines[f.baselines.length - 1]).toBeLessThanOrEqual(g.textH + g.pad);
    }
  });
  it("nama pendek memakai huruf lebih besar dari nama panjang; terlalu panjang dipotong …", () => {
    const g = labelGeometry(50, 25);
    expect(fitText("KAOS", g.textW, g.textH, measure).pt).toBeGreaterThan(fitText("Sepatu Lari Pria Ultraboost Light Running Shoes Black Edition Size 42 Limited", g.textW, g.textH, measure).pt);
    const long = fitText("x ".repeat(200), g.textW, g.textH, measure);
    expect(long.pt).toBe(4.5);
    expect(long.lines[long.lines.length - 1].endsWith("…")).toBe(true);
  });
  it("wrap memotong kata yang lebih panjang dari satu baris", () => {
    expect(wrapText("AAAAAAAAAA", 5 * 2 * PT_MM * 0.55 + 0.01, 2, measure).length).toBeGreaterThan(1);
  });
  it("modul QR dibaca dari SVG", () => {
    const { n, rects } = qrRects(renderToStaticMarkup(createElement(QRCodeSVG, { value: "ABC123", size: 100, level: "M", marginSize: 0 })));
    expect(n).toBe(21);
    expect(rects.length).toBeGreaterThan(40);
    expect(rects.every((r) => r.x + r.w <= n && r.y < n)).toBe(true);
    // pola finder (kotak 7×7 di tiga sudut) harus utuh: baris atas gelap penuh di kiri dan kanan (bentuk path "M14,0 h7" ikut terbaca)
    const dark = (x: number, y: number) => rects.some((r) => r.y === y && x >= r.x && x < r.x + r.w);
    for (let i = 0; i < 7; i++) { expect(dark(i, 0)).toBe(true); expect(dark(n - 1 - i, 0)).toBe(true); expect(dark(i, n - 1)).toBe(true); }
  });
});
