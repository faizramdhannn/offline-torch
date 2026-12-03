"use client";

import type { Day } from "@/lib/storeReport";

export const TRAFFIC_COLOR = "#2a78d6";
export const SURVEY_COLOR = "#eb6834";
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

const parts = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return { hari: HARI[d.getUTCDay()], tgl: `${d.getUTCDate()}/${d.getUTCMonth() + 1}` };
};

export function Legend() {
  return (
    <div className="flex items-center gap-4 text-[11px] text-gray-600">
      {[["Traffic (pengunjung)", TRAFFIC_COLOR], ["Survei", SURVEY_COLOR]].map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{label}
        </span>
      ))}
    </div>
  );
}

// Grafik harian traffic vs survei, semua batang berlabel angka. HTML biasa (bukan recharts) supaya label
// tidak pernah hilang/bertumpuk: ≤ 8 hari = batang tegak, lebih panjang = satu baris per hari.
// "–" = traffic belum diisi di sheet; hari yang belum tiba dikosongkan.
export function DailyChart({ days, today }: { days: Day[]; today: string }) {
  const max = Math.max(1, ...days.flatMap((d) => [d.traffic ?? 0, d.survey]));
  const bars = (d: Day) => {
    const future = d.date > today;
    return [
      { key: "t", value: d.traffic ?? 0, label: future ? "" : d.traffic === null ? "–" : String(d.traffic), color: TRAFFIC_COLOR },
      { key: "s", value: d.survey, label: future ? "" : String(d.survey), color: SURVEY_COLOR },
    ];
  };

  if (days.length <= 8) {
    return (
      <div className="flex items-end gap-1">
        {days.map((d) => (
          <div key={d.date} className="min-w-0 flex-1" title={`${parts(d.date).hari} ${parts(d.date).tgl}: traffic ${d.traffic ?? "belum diisi"}, survei ${d.survey}`}>
            <div className="flex h-28 items-end justify-center gap-0.5 border-b border-gray-200">
              {bars(d).map((b) => (
                <div key={b.key} className="flex h-full w-1/2 max-w-[18px] flex-col items-center justify-end">
                  <span className="text-[10px] font-semibold leading-4 tabular-nums text-gray-700">{b.label}</span>
                  <div className="w-full rounded-t" style={{ height: `${(b.value / max) * 80}%`, minHeight: b.value ? 3 : 0, background: b.color }} />
                </div>
              ))}
            </div>
            <p className={`mt-1 text-center text-[10px] leading-tight ${d.date === today ? "font-bold text-gray-900" : "text-gray-500"}`}>
              {parts(d.date).hari}<br />{parts(d.date).tgl}
            </p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
      {days.filter((d) => d.date <= today).reverse().map((d) => (
        <div key={d.date} className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-[10px] text-gray-500">{parts(d.date).hari} {parts(d.date).tgl}</span>
          <div className="min-w-0 flex-1 space-y-0.5">
            {bars(d).map((b) => (
              <div key={b.key} className="flex items-center gap-1">
                <div className="h-2.5 rounded-r" style={{ width: `${(b.value / max) * 85}%`, minWidth: b.value ? 3 : 0, background: b.color }} />
                <span className="text-[10px] font-semibold leading-3 tabular-nums text-gray-700">{b.label}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
