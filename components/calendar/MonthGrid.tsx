"use client";

import { eventColor, isOff, isTentative, optionLabel, PROPOSAL_STATUSES, monthCells, onDate, phaseOf, typeMeta, PHASE_LABEL, type CalendarEvent } from "@/lib/calendar";
import { dateText, storeText } from "./EventList";

export const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

// Satu bulan. Tanggal berjadwal diberi garis warna per jenis (tersambung untuk jadwal beberapa hari);
// yang sudah lewat tetap tampil tetapi pudar.
export function MonthGrid({ month, events, today, selected, compact, onSelect }: {
  month: string; events: CalendarEvent[]; today: string; selected: string; compact: boolean; onSelect: (date: string) => void;
}) {
  const maxBars = compact ? 2 : 3;
  return (
    <div className="modal-solid min-w-0 rounded-xl border border-gray-200 bg-white p-2 sm:p-3">
      <h3 className="mb-2 text-center text-sm font-semibold capitalize text-gray-800">{monthLabel(month)}</h3>
      <div className="grid grid-cols-7 text-center text-[10px] font-medium text-gray-400">
        {DAYS.map((d) => <div key={d} className={d === "Min" ? "text-red-400" : ""}>{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-1">
        {monthCells(month).map((date, i) => {
          if (!date) return <div key={i} />;
          const list = events.filter((e) => onDate(e, date));
          const running = list.some((e) => !isOff(e) && date === today);
          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelect(selected === date ? "" : date)}
              aria-label={`${date}${list.length ? `: ${list.map((e) => e.title).join(", ")}` : ""}`}
              aria-pressed={selected === date}
              className={`group relative flex min-w-0 flex-col items-center rounded-md py-0.5 ${compact ? "min-h-[34px]" : "min-h-[44px]"} ${selected === date ? "bg-primary/10 ring-1 ring-primary/50" : "hover:bg-gray-50"}`}
            >
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${date === today ? "bg-primary font-bold text-[#ffffff]" : list.length ? "font-semibold text-gray-900" : i % 7 === 6 ? "text-red-400" : "text-gray-500"} ${running ? "ring-2 ring-offset-1 ring-primary/40" : ""}`}>
                {Number(date.slice(8))}
              </span>
              <span className="mt-0.5 flex w-full flex-col gap-[2px]">
                {list.slice(0, maxBars).map((e) => (
                  <span
                    key={e.id}
                    className={`block h-[3px] ${e.start_date === date ? "ml-1 rounded-l-full" : ""} ${e.end_date === date ? "mr-1 rounded-r-full" : ""}`}
                    style={{ background: isTentative(e) ? `repeating-linear-gradient(90deg, ${eventColor(e)} 0 4px, transparent 4px 7px)` : eventColor(e), opacity: e.end_date < today ? 0.4 : 1 }}
                  />
                ))}
              </span>
              {list.length > maxBars && <span className="text-[9px] leading-none text-gray-400">+{list.length - maxBars}</span>}
              {list.length > 0 && (
                // Detail saat kursor di atas tanggal; hanya perangkat ber-hover (di HP, ketuk tanggal menyaring daftar).
                <span role="tooltip" className={`modal-solid pointer-events-none absolute top-full z-30 mt-1 hidden w-56 space-y-2 rounded-lg border border-gray-200 bg-white p-2.5 text-left shadow-xl [@media(hover:hover)]:group-hover:block group-focus-visible:block ${i % 7 < 2 ? "left-0" : i % 7 > 4 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>
                  {list.slice(0, 4).map((e) => (
                    <span key={e.id} className="block border-l-[3px] pl-2" style={{ borderLeftColor: eventColor(e) }}>
                      <span className={`block break-words text-xs font-semibold text-gray-900 ${isOff(e) ? "line-through" : ""}`}>{e.title}</span>
                      <span className="block text-[10px] text-gray-500">{typeMeta(e.type).label} · {PHASE_LABEL[phaseOf(e, today)]}{isTentative(e) ? ` · ${optionLabel(PROPOSAL_STATUSES, e.proposal_status)}` : ""}</span>
                      <span className="block text-[10px] text-gray-500">{dateText(e)}{e.start_time ? ` · ${[e.start_time, e.end_time].filter(Boolean).join(" – ")}` : ""}</span>
                      <span className="block break-words text-[10px] text-gray-500">{[storeText(e), e.location, e.organizer, e.pic && `PIC ${e.pic}`].filter(Boolean).join(" · ")}</span>
                    </span>
                  ))}
                  <span className="block text-[10px] text-gray-400">{list.length > 4 ? `+${list.length - 4} lainnya · ` : ""}Klik tanggal untuk detail & link</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
