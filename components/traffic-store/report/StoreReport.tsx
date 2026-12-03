"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { FileDown, ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "@/components/shared/Button";
import { TableSkeletonRows } from "@/components/shared/LoadingSkeleton";
import {
  groupBy, percent, periodRange, storeStats, sumStats, surveyDate, surveyStore, todayWib,
  type Group, type PeriodKey, type SurveyRow, type VisitorRow,
} from "@/lib/storeReport";
import { DailyChart, Legend, SURVEY_COLOR } from "./DailyChart";

const PERIODS: [PeriodKey, string][] = [
  ["this_week", "Minggu ini"], ["last_week", "Minggu lalu"], ["7d", "7 hari"],
  ["this_month", "Bulan ini"], ["last_month", "Bulan lalu"], ["custom", "Pilih tanggal"],
];

const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const num = (n: number) => n.toLocaleString("id-ID");
const pct = (a: number, b: number) => {
  const p = percent(a, b);
  return p === null ? "–" : `${Math.round(p)}%`;
};
const tanggal = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const chip = (active: boolean) =>
  `min-h-9 rounded-full border px-3 text-xs font-medium transition ${active ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 text-gray-600 hover:border-gray-400"}`;

function Kpi({ label, value, hint, now, before }: { label: string; value: string; hint: string; now?: number; before?: number }) {
  const delta = now !== undefined && before ? ((now - before) / before) * 100 : null;
  return (
    <div className="glass-card rounded-2xl p-4">
      <p className="text-[11px] font-medium text-gray-500">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold tabular-nums text-gray-900">{value}</p>
      {delta !== null && (
        <p className={`mt-0.5 flex items-center gap-0.5 text-[11px] font-semibold ${delta >= 0 ? "text-green-600" : "text-red-600"}`}>
          {delta >= 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
          {Math.abs(delta).toFixed(0)}% <span className="font-normal text-gray-400">vs {num(before!)}</span>
        </p>
      )}
      <p className="mt-0.5 text-[11px] text-gray-400">{hint}</p>
    </div>
  );
}

// Daftar batang mendatar: jumlah, porsi dari total, dan (opsional) berapa persen yang beli.
function BarList({ heading, note, groups, showConversion = true }: { heading: string; note?: string; groups: Group[]; showConversion?: boolean }) {
  const [all, setAll] = useState(false);
  const total = groups.reduce((s, g) => s + g.total, 0);
  const max = groups[0]?.total || 1;
  return (
    <div className="glass-card rounded-2xl p-4">
      <h3 className="text-sm font-semibold text-gray-800">{heading}</h3>
      {note && <p className="text-[11px] text-gray-400">{note}</p>}
      {groups.length === 0 ? (
        <p className="py-6 text-center text-xs text-gray-400">Belum ada data pada periode ini</p>
      ) : (
        <div className="mt-3 space-y-2.5">
          {(all ? groups : groups.slice(0, 6)).map((g) => (
            <div key={g.name}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0 break-words text-gray-700">{g.name}</span>
                <span className="shrink-0 tabular-nums text-gray-900">
                  <b>{num(g.total)}</b> <span className="text-gray-400">({pct(g.total, total)})</span>
                  {showConversion && <span className="ml-1.5 font-medium text-green-600">beli {num(g.beli)} · {pct(g.beli, g.total)}</span>}
                </span>
              </div>
              <div className="mt-1 h-2 rounded bg-gray-100">
                <div className="h-2 rounded" style={{ width: `${(g.total / max) * 100}%`, background: SURVEY_COLOR }} />
              </div>
            </div>
          ))}
          {groups.length > 6 && (
            <button type="button" onClick={() => setAll(!all)} className="min-h-9 text-xs font-medium text-gray-500 underline">
              {all ? "Ringkas" : `Lihat semua (${groups.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const Section = ({ heading, children }: { heading: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h2 className="pt-2 text-sm font-bold text-gray-900">{heading}</h2>
    {children}
  </section>
);

export function StoreReport() {
  const today = todayWib();
  const [period, setPeriod] = useState<PeriodKey>("this_week");
  const [custom, setCustom] = useState({ from: today, to: today });
  const [picked, setPicked] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<{ surveys: SurveyRow[]; visitors: VisitorRow[]; stores: string[] } | null>(null);
  const [error, setError] = useState("");

  const { from, to, prevFrom, prevTo } = periodRange(period, today, custom);

  useEffect(() => {
    let stale = false;
    setLoaded(null);
    setError("");
    // Sekali ambil mencakup periode pembanding.
    const q = `from=${prevFrom}&to=${to}`;
    const get = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error();
      return res.json();
    };
    Promise.all([get(`/api/traffic-store?${q}`), get(`/api/traffic-store/visitors?${q}`)])
      .then(([surveys, v]) => {
        if (!stale) setLoaded({ surveys: (surveys as SurveyRow[]).filter((r) => r.id), visitors: v.rows, stores: v.stores });
      })
      .catch(() => { if (!stale) setError("Gagal memuat report. Coba muat ulang halaman."); });
    return () => { stale = true; };
  }, [prevFrom, to]);

  const view = useMemo(() => {
    if (!loaded) return null;
    const allStores = [...new Set([...loaded.stores, ...loaded.surveys.map(surveyStore).filter(Boolean)])].sort();
    const stores = picked.length ? picked : allStores;
    const surveys = loaded.surveys.filter((r) => stores.includes(surveyStore(r)) && surveyDate(r) >= from && surveyDate(r) <= to);
    const stats = storeStats(surveys, loaded.visitors, stores, from, to);
    const active = stats.filter((s) => s.survey || s.traffic).sort((a, b) => b.traffic - a.traffic || b.survey - a.survey);
    return {
      allStores, surveys, active,
      empty: stats.filter((s) => !s.survey && !s.traffic).map((s) => s.store),
      total: sumStats(stats, from, to),
      prev: sumStats(storeStats(loaded.surveys, loaded.visitors, stores, prevFrom, prevTo), prevFrom, prevTo),
    };
  }, [loaded, picked, from, to, prevFrom, prevTo]);

  const exportXlsx = () => {
    if (!view) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(view.active.map((s) => ({
      Store: title(s.store), Traffic: s.traffic, Survei: s.survey, "% Tersurvei": pct(s.surveyMatched, s.traffic),
      Beli: s.beli, "Conversion": pct(s.beli, s.survey),
    }))), "Per Store");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(view.active.flatMap((s) => s.days.filter((d) => d.date <= today).map((d) => ({
      Tanggal: d.date, Store: title(s.store), Traffic: d.traffic ?? "", Survei: d.survey, Beli: d.beli,
    })))), "Harian");
    XLSX.writeFile(wb, `report_survey_store_${from}_${to}.xlsx`);
  };

  const toggleStore = (s: string) => setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  return (
    <div className="space-y-4">
      <div className="glass-card space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap gap-2">
          {PERIODS.map(([key, label]) => (
            <button key={key} type="button" onClick={() => setPeriod(key)} className={chip(period === key)}>{label}</button>
          ))}
        </div>
        {period === "custom" && (
          <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
            {(["from", "to"] as const).map((k) => (
              <label key={k} className="text-[11px] font-medium text-gray-500">
                {k === "from" ? "Dari" : "Sampai"}
                <input type="date" value={custom[k]} onChange={(e) => e.target.value && setCustom({ ...custom, [k]: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-2 text-xs text-gray-700" />
              </label>
            ))}
          </div>
        )}
        {view && (
          <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
            <button type="button" onClick={() => setPicked([])} className={chip(picked.length === 0)}>Semua store</button>
            {view.allStores.map((s) => (
              <button key={s} type="button" onClick={() => toggleStore(s)} className={chip(picked.includes(s))}>{title(s)}</button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-gray-500">
            <b className="text-gray-700">{tanggal(from)} – {tanggal(to)}</b> · dibandingkan {tanggal(prevFrom)} – {tanggal(prevTo)}
          </p>
          {view && view.active.length > 0 && <Button variant="outline" size="sm" icon={FileDown} onClick={exportXlsx}>Export XLSX</Button>}
        </div>
      </div>

      {error ? (
        <p className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p>
      ) : !view ? (
        <div className="glass-card rounded-2xl p-4"><TableSkeletonRows count={6} /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Traffic (pengunjung)" value={num(view.total.traffic)} now={view.total.traffic} before={view.prev.traffic} hint="dari sheet channel_traffic" />
            <Kpi label="Survei" value={num(view.total.survey)} now={view.total.survey} before={view.prev.survey} hint="data survei yang diisi" />
            <Kpi label="Pengunjung tersurvei" value={pct(view.total.surveyMatched, view.total.traffic)} hint={`${num(view.total.surveyMatched)} survei dari ${num(view.total.traffic)} pengunjung`} />
            <Kpi label="Conversion (survei yang beli)" value={pct(view.total.beli, view.total.survey)} hint={`${num(view.total.beli)} beli, ${num(view.total.survey - view.total.beli)} tidak beli`} />
          </div>

          <Section heading="Tren per store">
            <Legend />
            {view.total.missing > 0 && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                Tanda <b>–</b> berarti traffic belum diisi di sheet channel_traffic. Hari tersebut tidak ikut dihitung pada persentase tersurvei.
              </p>
            )}
            {view.active.length === 0 ? (
              <p className="glass-card rounded-2xl p-8 text-center text-sm text-gray-400">Belum ada data pada periode ini</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {view.active.map((s) => (
                  <div key={s.store} className="glass-card min-w-0 rounded-2xl p-4">
                    <h3 className="text-sm font-bold text-gray-900">{title(s.store)}</h3>
                    <div className="my-3 grid grid-cols-4 gap-1 text-center">
                      {[["Traffic", num(s.traffic)], ["Survei", num(s.survey)], ["Tersurvei", pct(s.surveyMatched, s.traffic)], ["Beli", pct(s.beli, s.survey)]].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-gray-50 py-1.5">
                          <p className="text-sm font-semibold tabular-nums text-gray-900">{value}</p>
                          <p className="text-[10px] text-gray-500">{label}</p>
                        </div>
                      ))}
                    </div>
                    <DailyChart days={s.days} today={today} />
                  </div>
                ))}
              </div>
            )}
            {view.empty.length > 0 && <p className="text-[11px] text-gray-400">Tanpa data pada periode ini: {view.empty.map(title).join(", ")}</p>}
          </Section>

          {view.active.length > 0 && (
            <Section heading="Gabungan semua store terpilih">
              <div className="glass-card rounded-2xl p-4"><DailyChart days={view.total.days} today={today} /></div>
              <div className="glass-card overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-gray-500">
                        {["Store", "Traffic", "Survei", "Tersurvei", "Beli", "Conversion"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {view.active.map((s) => (
                        <tr key={s.store} className="border-b border-gray-50 tabular-nums text-gray-700">
                          <td className="px-4 py-2.5 font-semibold">{title(s.store)}</td>
                          <td className="px-4 py-2.5">{num(s.traffic)}</td>
                          <td className="px-4 py-2.5">{num(s.survey)}</td>
                          <td className="px-4 py-2.5">{pct(s.surveyMatched, s.traffic)}</td>
                          <td className="px-4 py-2.5">{num(s.beli)}</td>
                          <td className="px-4 py-2.5">{pct(s.beli, s.survey)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Section>
          )}

          <Section heading="Kenapa beli / tidak beli">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BarList heading="Alasan tidak beli" groups={groupBy(view.surveys.filter((r) => r.customer_convert === "Tidak Beli"), "reason_not_buy")} showConversion={false} />
              <BarList heading="Alasan beli" groups={groupBy(view.surveys.filter((r) => r.customer_convert === "Beli"), "reason_buy")} showConversion={false} />
              <BarList heading="Budget customer" groups={groupBy(view.surveys, "budget_range")} />
              <BarList heading="Alternatif tempat beli" groups={groupBy(view.surveys, "alt_purchase_channel")} />
            </div>
          </Section>

          <Section heading="Dari mana customer datang">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BarList heading="Sumber kedatangan" groups={groupBy(view.surveys, "traffic_source")} />
              <BarList heading="Detail Walk-in" groups={groupBy(view.surveys, "organic_addition")} />
              <BarList heading="Detail WAG" groups={groupBy(view.surveys, "wag_addition")} />
              <BarList heading="Detail Eiger Referral" groups={groupBy(view.surveys, "eiger_addition")} />
            </div>
          </Section>

          <Section heading="Customer, produk, dan staff">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BarList heading="Kategori produk" groups={groupBy(view.surveys, "product_category")} />
              <BarList heading="Segment customer" groups={groupBy(view.surveys, "customer_segment")} />
              <BarList heading="Intensi kedatangan" groups={groupBy(view.surveys, "intention")} />
              <BarList heading="Brand kompetitor" groups={groupBy(view.surveys, "brand_competitor")} />
              <BarList heading="Survei per Taft" note="jumlah survei dan conversion tiap staff" groups={groupBy(view.surveys, "taft_name")} />
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
