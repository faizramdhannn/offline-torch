"use client";

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ComposedChart, Line, LineChart, LabelList, ReferenceLine, Cell,
} from "recharts";
import { Download, X, Calendar, Lightbulb } from "lucide-react";
import { RESULT_STATUS_OPTIONS, STATUS_META } from "./DomainBadges";
import { Canvasing } from "@/types";
import { chartTooltipStyle, chartAxisTick, chartGridStroke } from "@/components/shared/chartStyles";
import { canvasserStats, storeCanvassers, type Taft } from "@/lib/canvassers";
import { CanvasserStoreCards } from "./CanvasserStoreCards";
import { buildWeekly, groupBy, buildInsights, tally, type NamedTally } from "@/lib/canvasingReport";

// Warna cerita: hijau = berhasil, biru = masih berjalan, merah muda = gugur (Reject/Cancel)
const C_DEAL = "#10B981", C_PIPE = "#3B82F6", C_LOST = "#F87171";

// ── Derived data helpers ──────────────────────────────────────────────────────

export function buildReportData(filteredData: Canvasing[], toTitleCase: (s: string) => string) {
  const storesInData = [...new Set(filteredData.map((item) => item.store))];
  return storesInData.map((store) => {
    const storeData = filteredData.filter((item) => item.store === store);
    const row: Record<string, string | number> = { store: toTitleCase(store) };
    RESULT_STATUS_OPTIONS.forEach((status) => {
      row[status] = storeData.filter((item) => item.result_status === status).length;
    });
    row.total = storeData.length;
    return row;
  });
}

// ── Sub-components ────────────────────────────────────────────────────────────

const segLabel = { fill: "#fff", fontSize: 10, fontWeight: 600 } as const;
const hideZero = (v: unknown) => (typeof v === "number" && v > 0 ? v : "");

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-gray-800">{title}</p>
      {subtitle && <p className="mb-3 mt-0.5 text-[11px] text-gray-500">{subtitle}</p>}
      {!subtitle && <div className="mb-3" />}
      {children}
    </div>
  );
}

function Legend3() {
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
      {[["Deal", C_DEAL], ["Masih berjalan", C_PIPE], ["Gugur (Reject/Cancel)", C_LOST]].map(([n, c]) => (
        <div key={n} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: c }} />
          <span className="text-[11px] text-gray-500">{n}</span>
        </div>
      ))}
    </div>
  );
}

function Tip({ active, payload }: { active?: boolean; payload?: { payload: NamedTally & { label?: string } }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={chartTooltipStyle as React.CSSProperties} className="bg-white p-2.5 text-[11px] text-gray-700">
      <p className="mb-1 font-semibold text-gray-900">{d.name ?? d.label}</p>
      <p>Total: <b>{d.total}</b></p>
      <p style={{ color: C_DEAL }}>Deal: <b>{d.deal}</b></p>
      <p style={{ color: C_PIPE }}>Masih berjalan: <b>{d.pipeline}</b></p>
      <p style={{ color: C_LOST }}>Gugur: <b>{d.lost}</b></p>
      <p className="mt-1 border-t border-gray-100 pt-1">Win rate: <b>{String(d.rate).replace(".", ",")}%</b></p>
    </div>
  );
}

/** Bar horizontal bertumpuk Deal / berjalan / gugur, label angka di tiap segmen + total di ujung. */
function StackedBars({ data }: { data: NamedTally[] }) {
  const rows = data.map((d) => ({ ...d, _end: 0 }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, rows.length * 38 + 20)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 34, left: 4, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGridStroke} opacity={0.35} />
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="name" tick={{ ...chartAxisTick, fontSize: 11 }} width={96} axisLine={false} tickLine={false} />
        <Tooltip content={<Tip />} cursor={{ fill: "rgba(148,163,184,.12)" }} />
        <Bar dataKey="deal" stackId="a" fill={C_DEAL}><LabelList dataKey="deal" position="center" formatter={hideZero} style={segLabel} /></Bar>
        <Bar dataKey="pipeline" stackId="a" fill={C_PIPE}><LabelList dataKey="pipeline" position="center" formatter={hideZero} style={segLabel} /></Bar>
        <Bar dataKey="lost" stackId="a" fill={C_LOST}><LabelList dataKey="lost" position="center" formatter={hideZero} style={segLabel} /></Bar>
        <Bar dataKey="_end" stackId="a" fill="transparent" isAnimationActive={false}>
          <LabelList dataKey="total" position="right" style={{ fill: "#334155", fontSize: 11, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

const Empty = () => <div className="flex h-40 items-center justify-center text-sm text-gray-400">Tidak ada data</div>;

// ── ReportView ─────────────────────────────────────────────────────────────────

interface ReportViewProps {
  filteredData: Canvasing[];
  tafts: Taft[];
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (v: string) => void;
  onDateToChange: (v: string) => void;
  onExportXlsx: () => void;
  toTitleCase: (s: string) => string;
}

/**
 * Report view: filter tanggal, ringkasan insight otomatis, tren mingguan (kunjungan + win rate),
 * distribusi status, per toko / kategori / canvasser (semua dengan label data), dan tabel ringkas.
 * Murni presentasi — pengambilan data & ekspor tetap di page; hitungannya di lib/canvasingReport.ts.
 */
export function ReportView({
  filteredData,
  tafts,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  onExportXlsx,
  toTitleCase,
}: ReportViewProps) {
  const reportData = buildReportData(filteredData, toTitleCase);
  const hasDateFilter = dateFrom || dateTo;
  const weekly = buildWeekly(filteredData);
  const stores = groupBy(filteredData, "store", toTitleCase);
  const categories = groupBy(filteredData, "category", (s) => s, 8);
  const canvassers = canvasserStats(filteredData, tafts);
  const overall = tally(filteredData);
  const insights = buildInsights(filteredData, { weekly, stores, categories: groupBy(filteredData, "category"), canvassers });
  const statusRows = RESULT_STATUS_OPTIONS.map((st) => ({
    name: st,
    value: filteredData.filter((r) => r.result_status === st).length,
  }));
  const maxRate = Math.max(20, Math.ceil(Math.max(0, ...weekly.map((w) => w.rate)) / 10) * 10 + 10);

  return (
    <>
      {/* Report toolbar */}
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            Visit dari
          </p>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
              className="h-9 rounded-lg border border-gray-200 bg-gray-50 pl-7 pr-3 text-xs text-gray-700 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
            />
          </div>
        </div>
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            Sampai
          </p>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => onDateToChange(e.target.value)}
              className="h-9 rounded-lg border border-gray-200 bg-gray-50 pl-7 pr-3 text-xs text-gray-700 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
            />
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          {hasDateFilter && (
            <button
              onClick={() => {
                onDateFromChange("");
                onDateToChange("");
              }}
              className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-gray-500 hover:bg-gray-100"
            >
              <X className="h-3.5 w-3.5" /> Reset
            </button>
          )}
          <button
            onClick={onExportXlsx}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 shadow-sm hover:bg-gray-50"
          >
            <Download className="h-3.5 w-3.5" /> Export XLSX
          </button>
        </div>
      </div>

      {/* Ringkasan insight */}
      {insights.length > 0 && (
        <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Lightbulb className="h-4 w-4 text-amber-500" /> Ringkasan
          </div>
          <p className="text-base font-semibold leading-snug text-gray-900">{insights[0]}</p>
          {insights.length > 1 && (
            <ul className="mt-2 space-y-1">
              {insights.slice(1).map((t, i) => (
                <li key={i} className="flex gap-2 text-[13px] text-gray-600">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300" />
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Tren mingguan */}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Tren kunjungan mingguan" subtitle="Minggu dimulai Senin — hijau Deal, biru masih berjalan, merah muda gugur">
          {weekly.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={weekly} margin={{ top: 18, right: 8, left: -18, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridStroke} opacity={0.35} />
                  <XAxis dataKey="label" tick={chartAxisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={chartAxisTick} allowDecimals={false} axisLine={false} tickLine={false} />
                  <Tooltip content={<Tip />} cursor={{ fill: "rgba(148,163,184,.12)" }} />
                  <Bar dataKey="deal" stackId="w" fill={C_DEAL}><LabelList dataKey="deal" position="center" formatter={hideZero} style={segLabel} /></Bar>
                  <Bar dataKey="pipeline" stackId="w" fill={C_PIPE}><LabelList dataKey="pipeline" position="center" formatter={hideZero} style={segLabel} /></Bar>
                  <Bar dataKey="lost" stackId="w" fill={C_LOST} radius={[3, 3, 0, 0]}><LabelList dataKey="lost" position="center" formatter={hideZero} style={segLabel} /></Bar>
                  <Line dataKey="total" stroke="none" dot={false} activeDot={false} isAnimationActive={false} legendType="none">
                    <LabelList dataKey="total" position="top" style={{ fill: "#334155", fontSize: 11, fontWeight: 700 }} />
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
              <Legend3 />
            </>
          ) : <Empty />}
        </Card>

        <Card title="Win rate mingguan" subtitle={`Persentase kunjungan yang jadi Deal — garis putus-putus = rata-rata periode (${String(overall.rate).replace(".", ",")}%)`}>
          {weekly.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={weekly} margin={{ top: 18, right: 16, left: -18, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridStroke} opacity={0.35} />
                <XAxis dataKey="label" tick={chartAxisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis tick={chartAxisTick} domain={[0, maxRate]} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip />} />
                <ReferenceLine y={overall.rate} stroke="#94A3B8" strokeDasharray="5 4" />
                <Line dataKey="rate" stroke={C_DEAL} strokeWidth={2.5} dot={{ r: 3.5, fill: C_DEAL, strokeWidth: 0 }} activeDot={{ r: 5 }}>
                  <LabelList dataKey="rate" position="top" formatter={(v: unknown) => `${String(v).replace(".", ",")}%`} style={{ fill: "#047857", fontSize: 11, fontWeight: 700 }} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          ) : <Empty />}
        </Card>
      </div>

      {/* Status & per toko */}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Posisi prospek berdasarkan status" subtitle="Dari tahap awal sampai hasil akhir, dengan jumlah dan persentasenya">
          {filteredData.length > 0 ? (
            <ResponsiveContainer width="100%" height={Math.max(220, statusRows.length * 36 + 20)}>
              <BarChart data={statusRows} layout="vertical" margin={{ top: 4, right: 70, left: 4, bottom: 4 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" tick={{ ...chartAxisTick, fontSize: 11 }} width={120} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => [`${v} kunjungan`, ""]} contentStyle={chartTooltipStyle} cursor={{ fill: "rgba(148,163,184,.12)" }} />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {statusRows.map((r) => <Cell key={r.name} fill={STATUS_META[r.name]?.color || "#94A3B8"} />)}
                  <LabelList dataKey="value" position="right" formatter={(v: unknown) => `${v} (${Math.round((Number(v) / filteredData.length) * 100)}%)`} style={{ fill: "#334155", fontSize: 11, fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty />}
        </Card>

        <Card title="Kunjungan per toko" subtitle="Total di ujung bar; arahkan kursor untuk melihat win rate tiap toko">
          {stores.length > 0 ? (<><StackedBars data={stores} /><Legend3 /></>) : <Empty />}
        </Card>
      </div>

      <div className="mb-4">
        <p className="text-sm font-semibold text-gray-800">Canvasser teraktif per toko</p>
        <p className="mb-3 mt-0.5 text-[11px] text-gray-500">Total toko menghitung tiap kunjungan sekali. Kunjungan tim masuk ke setiap Taft anggotanya, jadi jumlah per Taft bisa lebih besar dari total toko.</p>
        <CanvasserStoreCards stores={storeCanvassers(filteredData, tafts)} toTitleCase={toTitleCase} />
      </div>

      {/* Kategori */}
      <div className="mb-4">
        <Card title="Kategori prospek teratas" subtitle="8 kategori dengan kunjungan terbanyak">
          {categories.length > 0 ? (<><StackedBars data={categories} /><Legend3 /></>) : <Empty />}
        </Card>
      </div>

      {/* Summary table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/60">
                <th className="px-2 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  Store
                </th>
                {RESULT_STATUS_OPTIONS.map((status) => (
                  <th
                    key={status}
                    className="px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-gray-500"
                  >
                    {status}
                  </th>
                ))}
                <th className="px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-primary">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {reportData.map((row, index) => (
                <tr key={index} className="hover:bg-gray-50/60">
                  <td className="px-2 py-1 font-medium text-gray-700">
                    {row.store as string}
                  </td>
                  {RESULT_STATUS_OPTIONS.map((status) => (
                    <td key={status} className="px-2 py-1 text-center">
                      {(row[status] as number) > 0 ? (
                        <span
                          className="font-semibold"
                          style={{ color: STATUS_META[status]?.color }}
                        >
                          {row[status] as number}
                        </span>
                      ) : (
                        <span className="text-gray-200">—</span>
                      )}
                    </td>
                  ))}
                  <td className="px-2 py-1 text-center font-semibold text-primary">
                    {row.total as number}
                  </td>
                </tr>
              ))}

              {/* Grand total */}
              {reportData.length > 1 && (
                <tr className="border-t-2 border-gray-200 bg-gray-50/80">
                  <td className="px-2 py-1 font-bold text-gray-700">Total</td>
                  {RESULT_STATUS_OPTIONS.map((status) => {
                    const total = reportData.reduce(
                      (sum, row) => sum + ((row[status] as number) || 0),
                      0
                    );
                    return (
                      <td
                        key={status}
                        className="px-2 py-1 text-center font-bold"
                        style={{
                          color: total > 0 ? STATUS_META[status]?.color : "#D1D5DB",
                        }}
                      >
                        {total > 0 ? total : "—"}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 text-center font-bold text-primary">
                    {reportData.reduce(
                      (sum, row) => sum + (row.total as number),
                      0
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {reportData.length === 0 && (
            <div className="py-16 text-center text-sm text-gray-400">
              Tidak ada data untuk ditampilkan
            </div>
          )}
        </div>
      </div>
    </>
  );
}