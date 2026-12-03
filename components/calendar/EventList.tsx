"use client";

import Link from "next/link";
import { Clock, ExternalLink, MapPin, Pencil, Store, Trash2, User } from "lucide-react";
import { eventColor, isOff, optionLabel, phaseOf, typeMeta, BENEFITS, PHASE_LABEL, PROPOSAL_STATUSES, type CalendarEvent, type Phase } from "@/lib/calendar";
import { monthLabel } from "./MonthGrid";

const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const dateText = (e: CalendarEvent) => (e.start_date === e.end_date ? fmt(e.start_date) : `${fmt(e.start_date)} – ${fmt(e.end_date)}`);
const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
export const storeText = (e: CalendarEvent) => (e.stores.includes("all") ? "Semua toko" : e.stores.map(title).join(", "));
export const PHASE_CLASS: Record<Phase, string> = {
  akan_datang: "bg-blue-50 text-blue-700", berlangsung: "bg-amber-100 text-amber-800", selesai: "bg-green-100 text-green-700",
  lewat: "bg-gray-100 text-gray-500", batal: "bg-gray-100 text-gray-500", not_join: "bg-gray-100 text-gray-500",
};

export function EventList({ events, today, fromMonth, canManage, onEdit, onDelete }: {
  events: CalendarEvent[]; today: string; fromMonth: string; canManage: boolean; onEdit: (e: CalendarEvent) => void; onDelete: (e: CalendarEvent) => void;
}) {
  // Dikelompokkan per bulan mulai; jadwal yang mulai sebelum rentang masuk bulan pertama (tampil sekali saja).
  const groups = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const m = e.start_date.slice(0, 7) < fromMonth ? fromMonth : e.start_date.slice(0, 7);
    groups.set(m, [...(groups.get(m) || []), e]);
  }
  if (!events.length) return <p className="modal-solid rounded-xl border border-gray-200 bg-white px-4 py-8 text-center text-sm text-gray-400">Belum ada jadwal.</p>;
  return (
    <div className="space-y-4">
      {[...groups].map(([month, list]) => (
        <section key={month}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{monthLabel(month)} · {list.length} jadwal</h3>
          <ul className="space-y-2">
            {list.map((e) => {
              const phase = phaseOf(e, today);
              const time = [e.start_time, e.end_time].filter(Boolean).join(" – ");
              return (
                <li key={e.id} className="modal-solid relative rounded-xl border border-gray-200 border-l-4 bg-white p-3 transition-shadow hover:shadow-md md:p-4" style={{ borderLeftColor: eventColor(e) }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-[#ffffff]" style={{ backgroundColor: eventColor(e) }}>{typeMeta(e.type).label}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${PHASE_CLASS[phase]}`}>{PHASE_LABEL[phase]}</span>
                        {e.proposal_status && e.proposal_status !== "not_join" && <span className="rounded-full border border-gray-300 px-2 py-0.5 text-[10px] font-medium text-gray-600">{optionLabel(PROPOSAL_STATUSES, e.proposal_status)}</span>}
                      </div>
                      <p className={`mt-1.5 break-words [overflow-wrap:anywhere] text-sm font-semibold text-gray-900 ${isOff(e) ? "line-through opacity-60" : ""}`}>
                        {/* Seluruh kartu bisa diklik; tombol & link di dalamnya berada di atasnya (z-10). */}
                        <Link href={`/calendar/${encodeURIComponent(e.id)}`} className="after:absolute after:inset-0 after:rounded-xl">{e.title}</Link>
                      </p>
                      <p className="mt-0.5 text-xs text-gray-600">{dateText(e)}</p>
                    </div>
                    {canManage && (
                      <div className="relative z-10 flex shrink-0 gap-1">
                        <button type="button" onClick={() => onEdit(e)} aria-label={`Edit ${e.title}`} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => onDelete(e)} aria-label={`Hapus ${e.title}`} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 [&_svg]:shrink-0">
                    {time && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{time}</span>}
                    <span className="inline-flex items-center gap-1"><Store className="h-3.5 w-3.5" />{storeText(e)}</span>
                    {e.location && <span className="inline-flex items-center gap-1 break-all"><MapPin className="h-3.5 w-3.5" />{e.location}</span>}
                    {e.pic && <span className="inline-flex min-w-0 items-center gap-1 break-all"><User className="h-3.5 w-3.5" />{e.pic}</span>}
                  </div>
                  {(e.organizer || e.benefit || e.price || e.sender_name || e.sender_phone || e.proposal_date) && (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                      {([["Penyelenggara", e.organizer], ["Benefit", optionLabel(BENEFITS, e.benefit)], ["Harga", e.price], ["Proposal masuk", e.proposal_date && fmt(e.proposal_date)], ["Pengirim", e.sender_name]] as const).filter(([, v]) => v).map(([k, v]) => (
                        <div key={k} className="flex min-w-0 gap-1"><dt className="shrink-0 text-gray-400">{k}:</dt><dd className="min-w-0 break-words [overflow-wrap:anywhere] text-gray-700">{v}</dd></div>
                      ))}
                      {e.sender_phone && <div className="flex gap-1"><dt className="text-gray-400">WA:</dt><dd><a href={`https://wa.me/${e.sender_phone}`} target="_blank" rel="noopener noreferrer" className="relative z-10 text-gray-700 underline">{e.sender_phone}</a></dd></div>}
                    </dl>
                  )}
                  {e.description && <p className="mt-2 whitespace-pre-line break-words [overflow-wrap:anywhere] text-xs text-gray-600">{e.description}</p>}
                  {e.links.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {e.links.map((l, i) => (
                        <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="relative z-10 inline-flex min-h-[32px] min-w-0 max-w-full items-center gap-1.5 break-all rounded-lg py-1 border border-gray-200 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"><ExternalLink className="h-3.5 w-3.5 shrink-0" />{l.label}</a>
                      ))}
                    </div>
                  )}
                  {e.created_by && <p className="mt-2 text-[10px] text-gray-400">Dibuat oleh {e.created_by} · {e.created_at}{e.update_at && e.update_at !== e.created_at ? ` · diubah oleh ${e.update_by} · ${e.update_at}` : ""}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
