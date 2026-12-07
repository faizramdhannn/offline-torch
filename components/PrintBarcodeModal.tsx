"use client";

import { notify } from "@/lib/dialog";
import { useState, useCallback } from "react";
import { useMemo } from "react";
import { PT_MM, fitText, labelGeometry, type Measure } from "@/lib/labelLayout";
import { buildLabelPdf, qrOf } from "@/lib/labelPdf";

interface StockItem {
  sku: string;
  item_name: string;
  category?: string;
  grade?: string;
  link_url?: string;
  image_url?: string;
}

interface SelectedItem {
  sku: string;
  item_name: string;
  qty: number;
}

interface PaperSize {
  id: string;
  label: string;
  w: number; // mm
  h: number; // mm
}

interface Props {
  items: StockItem[];
  onClose: () => void;
}

const PAPER_SIZES: PaperSize[] = [
  { id: "a4", label: "A4", w: 210, h: 297 },
  { id: "a5", label: "A5", w: 148, h: 210 },
  { id: "a6", label: "A6", w: 105, h: 148 },
  { id: "f4", label: "F4", w: 210, h: 330 },
];

// Ukuran label (mm). Bawaan 50×25 untuk printer label thermal; bisa diubah sesuai gulungan yang dipakai.
const LABEL_PRESETS = [
  { w: 50, h: 25 },
  { w: 40, h: 20 },
  { w: 30, h: 15 },
  { w: 60, h: 30 },
  { w: 20, h: 25 },
];
const MARGIN_MM = 5;

function calcGrid(paper: PaperSize, lw: number, lh: number) {
  const cols = Math.max(0, Math.floor((paper.w - MARGIN_MM * 2) / lw));
  const rows = Math.max(0, Math.floor((paper.h - MARGIN_MM * 2) / lh));
  return { cols, rows, max: cols * rows };
}

function toProperCase(str: string) {
  if (!str) return "";
  return str.toLowerCase().split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

// Lebar teks (mm) dari kanvas browser: Arial tebal = metrik Helvetica tebal yang dipakai PDF, jadi pratinjau = hasil cetak.
let measureCtx: CanvasRenderingContext2D | null = null;
const measureBrowser: Measure = (text, pt) => {
  if (!measureCtx && typeof document !== "undefined") {
    measureCtx = document.createElement("canvas").getContext("2d");
    if (measureCtx) measureCtx.font = "bold 100px Arial, Helvetica, sans-serif";
  }
  return measureCtx ? (measureCtx.measureText(text).width / 100) * pt * PT_MM : text.length * pt * PT_MM * 0.6;
};

// Satu label dalam SVG berukuran mm (viewBox = ukuran label): QR kotak di kiri, nama produk di kanan.
function LabelSvg({ sku, item_name, w, h, widthPx, guide }: { sku: string; item_name: string; w: number; h: number; widthPx: number; guide?: boolean }) {
  const g = labelGeometry(w, h);
  const fit = useMemo(() => fitText(item_name.toUpperCase(), g.textW, g.textH, measureBrowser), [item_name, g.textW, g.textH]);
  const { n, rects } = qrOf(sku);
  const mod = g.qr / n;
  return (
    <svg width={widthPx} height={(widthPx * h) / w} viewBox={`0 0 ${w} ${h}`} style={{ display: "block", background: "#ffffff" }}>
      {guide && <rect x={0.05} y={0.05} width={w - 0.1} height={h - 0.1} fill="none" stroke="#d1d5db" strokeWidth={0.1} />}
      {rects.map((r, i) => <rect key={i} x={g.qrX + r.x * mod} y={g.qrY + r.y * mod} width={r.w * mod} height={mod} fill="#000000" shapeRendering="crispEdges" />)}
      {fit.lines.map((line, i) => (
        <text key={i} x={g.textX} y={g.pad + fit.baselines[i]} fontSize={fit.pt * PT_MM} fontFamily="Arial, Helvetica, sans-serif" fontWeight={700} fill="#000000">{line}</text>
      ))}
    </svg>
  );
}

export default function PrintBarcodeModal({ items, onClose }: Props) {
  const [mode, setMode] = useState<"roll" | "sheet">("roll"); // roll = printer label thermal (1 label per halaman, seperti BarTender)
  const [labelW, setLabelW] = useState(50);
  const [labelH, setLabelH] = useState(25);
  const [selectedPaper, setSelectedPaper] = useState<PaperSize>(PAPER_SIZES[0]);
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);
  const [search, setSearch] = useState("");
  const [previewPage, setPreviewPage] = useState(1);
  const [generating, setGenerating] = useState(false);

  const lw = Math.min(200, Math.max(10, labelW || 0));
  const lh = Math.min(200, Math.max(8, labelH || 0));
  const sheet = mode === "sheet";
  const grid = sheet ? calcGrid(selectedPaper, lw, lh) : { cols: 1, rows: 1, max: 1 };
  const totalLabels = selectedItems.reduce((s, i) => s + i.qty, 0);
  const totalPages = Math.max(1, Math.ceil(totalLabels / Math.max(1, grid.max)));

  const allLabels: SelectedItem[] = [];
  selectedItems.forEach((si) => {
    for (let i = 0; i < si.qty; i++) allLabels.push(si);
  });
  const pageNo = Math.min(previewPage, totalPages);
  const pageLabels = allLabels.slice((pageNo - 1) * grid.max, pageNo * grid.max);

  const uniqueItems = items.filter(
    (item, idx, arr) => arr.findIndex((i) => i.sku === item.sku) === idx
  );
  const filteredItems = uniqueItems.filter((item) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return item.sku.toLowerCase().includes(q) || item.item_name.toLowerCase().includes(q);
  });

  const isSelected = (sku: string) => selectedItems.some((i) => i.sku === sku);

  const addItem = (item: StockItem) => {
    if (isSelected(item.sku)) return;
    setSelectedItems((prev) => [...prev, { sku: item.sku, item_name: item.item_name, qty: 1 }]);
  };

  const removeItem = (sku: string) => {
    setSelectedItems((prev) => prev.filter((i) => i.sku !== sku));
  };

  const setQty = (sku: string, val: number) => {
    const qty = Math.max(0, Math.min(9999, val || 0));
    if (qty === 0) removeItem(sku);
    else setSelectedItems((prev) => prev.map((i) => (i.sku === sku ? { ...i, qty } : i)));
  };

  const handleDownload = useCallback(async () => {
    if (totalLabels === 0 || grid.max === 0) return;
    setGenerating(true);
    try {
      const jsPDF = (await import("jspdf")).default;
      const doc = buildLabelPdf(jsPDF, {
        labels: allLabels, w: lw, h: lh,
        sheet: sheet ? { w: selectedPaper.w, h: selectedPaper.h, margin: MARGIN_MM, cols: grid.cols, rows: grid.rows } : undefined,
      });
      doc.save(`label_${sheet ? selectedPaper.label.toLowerCase() : `${lw}x${lh}`}_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error("PDF error:", err);
      notify("Gagal membuat PDF label.");
    } finally {
      setGenerating(false);
    }
  }, [allLabels, selectedPaper, totalLabels, grid.max, grid.cols, sheet, lw, lh]);

  const PREVIEW_BOX_W = 320;
  const pw = sheet ? selectedPaper.w : lw;
  const ph = sheet ? selectedPaper.h : lh;
  const scale = PREVIEW_BOX_W / pw;
  const previewH = ph * scale;
  const previewLabelW = lw * scale;
  const previewLabelH = lh * scale;
  const previewMargin = sheet ? MARGIN_MM * scale : 0;
  const emptyLabel = { sku: "SKU", item_name: "Nama Produk" };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl shadow-2xl w-full mx-4 flex flex-col"
        style={{ maxWidth: 820, maxHeight: "92vh", overflow: "hidden" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Print Label Barcode</h2>
            <p className="text-xs text-gray-400 mt-0.5">Label {lw} × {lh} mm · QR code di kiri, nama produk di kanan</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col gap-0 md:flex-row">

            {/* Left panel */}
            <div className="flex-1 px-4 py-5 md:px-6 md:border-r border-gray-100 border-b md:border-b-0" style={{ minWidth: 0 }}>

              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest mb-2">1. Ukuran label &amp; kertas</p>
              <div className="grid grid-cols-2 gap-2 mb-3">
                {([["roll", "Roll thermal", "1 label per halaman"], ["sheet", "Kertas lembar", "A4 / A5 / A6 / F4"]] as const).map(([id, title, sub]) => (
                  <button key={id} onClick={() => { setMode(id); setPreviewPage(1); }}
                    className={`rounded-lg border py-2 px-2 text-center transition-all ${mode === id ? "border-gray-800 bg-blue-50 text-blue-700" : "border-gray-200 bg-white hover:bg-gray-50 text-gray-700"}`}>
                    <div className="text-sm font-semibold">{title}</div>
                    <div className="text-[10px] text-gray-400">{sub}</div>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {LABEL_PRESETS.map((p) => (
                  <button key={`${p.w}x${p.h}`} onClick={() => { setLabelW(p.w); setLabelH(p.h); setPreviewPage(1); }}
                    className={`rounded-full border px-3 py-1 text-xs ${p.w === lw && p.h === lh ? "border-gray-800 bg-blue-50 text-blue-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                    {p.w}×{p.h}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 mb-4 text-xs text-gray-600">
                <span>Lebar</span>
                <input type="number" min={10} max={200} value={labelW} onChange={(e) => setLabelW(parseFloat(e.target.value) || 0)} className="w-16 rounded border border-gray-200 px-2 py-1 text-center" />
                <span>× Tinggi</span>
                <input type="number" min={8} max={200} value={labelH} onChange={(e) => setLabelH(parseFloat(e.target.value) || 0)} className="w-16 rounded border border-gray-200 px-2 py-1 text-center" />
                <span>mm</span>
              </div>

              {sheet && (
                <>
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {PAPER_SIZES.map((p) => {
                      const g = calcGrid(p, lw, lh);
                      const active = p.id === selectedPaper.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => { setSelectedPaper(p); setPreviewPage(1); }}
                          className={`rounded-lg border py-2 px-1 text-center transition-all ${
                            active ? "border-gray-800 bg-blue-50 text-blue-700" : "border-gray-200 bg-white hover:bg-gray-50 text-gray-700"
                          }`}
                        >
                          <div className="text-sm font-semibold">{p.label}</div>
                          <div className={`text-[9px] mt-0.5 ${active ? "text-blue-500" : "text-gray-400"}`}>{p.w / 10}×{p.h / 10} cm</div>
                          <div className={`text-[9px] font-semibold mt-1 ${active ? "text-blue-600" : "text-gray-500"}`}>maks. {g.max} label</div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="rounded-lg bg-gray-50 px-3 py-2 mb-5 text-xs text-gray-500">
                    {grid.max === 0 ? "Label lebih besar dari kertas." : <>{grid.cols} kolom × {grid.rows} baris = <span className="font-semibold text-gray-700">{grid.max} label per halaman</span></>}
                  </div>
                </>
              )}
              {!sheet && <p className="rounded-lg bg-gray-50 px-3 py-2 mb-5 text-xs text-gray-500">Ukuran halaman PDF = ukuran label ({lw}×{lh} mm). Saat mencetak pilih skala <span className="font-semibold text-gray-700">100% / Actual size</span> dan ukuran kertas yang sama dengan label.</p>}

              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest mb-2">2. Pilih item &amp; jumlah</p>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari SKU atau nama produk…"
                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs mb-2 focus:outline-none focus:ring-1 focus:ring-blue-400"
              />

              <div className="border border-gray-100 rounded-lg overflow-y-auto mb-3" style={{ maxHeight: 180 }}>
                {filteredItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-400">Tidak ada item ditemukan</div>
                ) : (
                  filteredItems.map((item) => {
                    const sel = isSelected(item.sku);
                    return (
                      <div
                        key={item.sku}
                        className={`flex items-center gap-2 px-3 py-2 border-b border-gray-50 last:border-0 cursor-pointer hover:bg-gray-50 transition-colors ${sel ? "bg-blue-50" : ""}`}
                        onClick={() => (sel ? removeItem(item.sku) : addItem(item))}
                      >
                        <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${sel ? "border-gray-800 bg-gray-800" : "border-gray-300 bg-white"}`}>
                          {sel && (
                            <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-gray-800 truncate">{item.sku}</p>
                          <p className="text-[10px] text-gray-400 truncate">{toProperCase(item.item_name)}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {selectedItems.length > 0 && (
                <div className="border border-gray-100 rounded-lg overflow-hidden mb-3">
                  <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-100">
                    <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">Item dipilih ({selectedItems.length})</span>
                  </div>
                  {selectedItems.map((si) => (
                    <div key={si.sku} className="flex items-center gap-2 px-3 py-2 border-b border-gray-50 last:border-0">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-gray-800 truncate">{si.sku}</p>
                        <p className="text-[10px] text-gray-400 truncate">{toProperCase(si.item_name)}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => setQty(si.sku, si.qty - 1)} className="w-6 h-6 border border-gray-200 rounded text-gray-600 hover:bg-gray-100 flex items-center justify-center text-sm font-medium">−</button>
                        <input
                          type="number"
                          min={1}
                          max={9999}
                          value={si.qty}
                          onChange={(e) => setQty(si.sku, parseInt(e.target.value) || 0)}
                          className="w-12 h-6 text-center border border-gray-200 rounded text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-400"
                        />
                        <button onClick={() => setQty(si.sku, si.qty + 1)} className="w-6 h-6 border border-gray-200 rounded text-gray-600 hover:bg-gray-100 flex items-center justify-center text-sm font-medium">+</button>
                        <button onClick={() => removeItem(si.sku)} className="w-6 h-6 flex items-center justify-center text-gray-300 hover:text-red-400 transition-colors ml-1">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className={`rounded-lg px-3 py-2 flex items-center justify-between ${
                totalLabels > grid.max ? "bg-amber-50 border border-amber-200"
                : totalLabels > 0 ? "bg-green-50 border border-green-200"
                : "bg-gray-50 border border-gray-100"
              }`}>
                <span className="text-xs text-gray-600">Total label dipilih</span>
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-bold ${totalLabels > grid.max ? "text-amber-600" : totalLabels > 0 ? "text-green-600" : "text-gray-400"}`}>
                    {totalLabels}
                  </span>
                  {totalLabels > grid.max && (
                    <span className="text-[10px] text-amber-500">→ {totalPages} halaman</span>
                  )}
                </div>
              </div>
            </div>

            {/* Right panel — preview */}
            <div className="w-full px-4 py-5 md:w-[380px] md:shrink-0 md:px-6">
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest mb-3">3. Preview {sheet ? "tata letak" : "label"}</p>

              <div className="border border-gray-200 rounded-lg bg-gray-50 flex items-center justify-center p-3 mb-3" style={{ minHeight: 120 }}>
                <div style={{ width: PREVIEW_BOX_W, height: previewH, background: "#fff", border: "1px solid #d1d5db", position: "relative", borderRadius: 2, overflow: "hidden", flexShrink: 0 }}>
                  {grid.max > 0 && Array.from({ length: grid.rows }).map((_, r) =>
                    Array.from({ length: grid.cols }).map((_, c) => {
                      const lbl = pageLabels[r * grid.cols + c];
                      const x = previewMargin + c * previewLabelW;
                      const y = previewMargin + r * previewLabelH;
                      if (!lbl && totalLabels > 0) return <div key={`${r}-${c}`} style={{ position: "absolute", left: x, top: y, width: previewLabelW, height: previewLabelH, border: "0.5px dashed #e5e7eb" }} />;
                      const shown = lbl || emptyLabel;
                      return (
                        <div key={`${r}-${c}`} style={{ position: "absolute", left: x, top: y, opacity: lbl ? 1 : 0.35 }}>
                          <LabelSvg sku={shown.sku} item_name={shown.item_name} w={lw} h={lh} widthPx={previewLabelW} guide={sheet} />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="text-center mb-3">
                <p className="text-xs text-gray-500">
                  Halaman <span className="font-semibold text-gray-700">{pageNo}</span> dari{" "}
                  <span className="font-semibold text-gray-700">{totalPages}</span>
                  {" · "}
                  <span className="font-semibold text-gray-700">{totalLabels}</span> label total
                </p>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mb-3">
                  <button onClick={() => setPreviewPage((p) => Math.max(1, p - 1))} disabled={pageNo === 1} className="px-3 py-1 text-xs border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50">← Prev</button>
                  <span className="text-xs text-gray-500">{pageNo} / {totalPages}</span>
                  <button onClick={() => setPreviewPage((p) => Math.min(totalPages, p + 1))} disabled={pageNo === totalPages} className="px-3 py-1 text-xs border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50">Next →</button>
                </div>
              )}

              <div className="rounded-lg bg-gray-50 px-3 py-2.5 space-y-1">
                {[
                  ["Mode", sheet ? `Lembar ${selectedPaper.label} (${selectedPaper.w / 10}×${selectedPaper.h / 10} cm)` : "Roll thermal"],
                  ["Ukuran label", `${lw} × ${lh} mm`],
                  ["Tata letak", sheet ? `${grid.cols} × ${grid.rows} = ${grid.max} per halaman` : "1 label per halaman"],
                  ["Total halaman", `${totalPages}`],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-[10px] text-gray-400">{k}</span>
                    <span className="text-[10px] font-semibold text-gray-600">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
          <button onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors">
            Batal
          </button>
          <button
            onClick={handleDownload}
            disabled={totalLabels === 0 || generating || grid.max === 0}
            className="flex items-center gap-2 px-5 py-2 bg-gray-800 hover:bg-gray-900 text-white text-sm font-medium rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {generating ? "Membuat PDF…" : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                </svg>
                Download PDF
                {totalLabels > 0 && <span className="bg-gray-800 text-white text-[10px] rounded px-1.5 py-0.5">{totalLabels} label · {totalPages} hal</span>}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
