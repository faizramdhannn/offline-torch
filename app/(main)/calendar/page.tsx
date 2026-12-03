"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { Button } from "@/components/shared/Button";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { MonthGrid } from "@/components/calendar/MonthGrid";
import { EventList, dateText } from "@/components/calendar/EventList";
import { EventModal } from "@/components/calendar/EventModal";
import { useCalendar } from "@/components/calendar/useCalendar";
import { addMonths, inMonths, monthRange, onDate, storeKey, EVENT_TYPES, MAX_MONTHS, PROPOSAL_STATUSES, type CalendarEvent, type EventInput } from "@/lib/calendar";
import { todayWib } from "@/lib/storeReport";

const QUICK = [{ n: 1, label: "Bulan ini" }, { n: 2, label: "2 bulan" }, { n: 3, label: "3 bulan" }, { n: 12, label: "1 tahun" }];
const field = "min-h-[36px] min-w-0 rounded-lg border border-gray-200 px-2 text-xs";

export default function CalendarPage() {
  useSessionGuard();
  const today = todayWib();
  const thisMonth = today.slice(0, 7);
  // Filter disimpan di URL supaya tetap sama saat kembali dari halaman detail.
  const [init] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search));
  const pick = (k: string, d = "") => init.get(k) || d;
  const month = (k: string, d: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(pick(k)) ? pick(k) : d);
  const [from, setFrom] = useState(() => month("from", thisMonth));
  const [to, setTo] = useState(() => month("to", month("from", thisMonth)));
  const [type, setType] = useState(() => pick("type"));
  const [store, setStore] = useState(() => pick("store"));
  const [proposal, setProposal] = useState(() => pick("proposal"));
  const [selected, setSelected] = useState(() => pick("date"));
  const { events, canManage, loading, loadError, setLoadError, load, save: saveEvent, remove: removeEvent } = useCalendar();
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<CalendarEvent | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(Object.entries({ from: from === thisMonth ? "" : from, to: to === thisMonth ? "" : to, type, store, proposal, date: selected }).filter(([, v]) => v)).toString();
    const search = q ? `?${q}` : "";
    sessionStorage.setItem("calendarQuery", search);
    window.history.replaceState(null, "", `${window.location.pathname}${search}`);
  }, [from, to, type, store, proposal, selected, thisMonth]);

  const months = monthRange(from, to);
  const last = months[months.length - 1];
  const stores = [...new Set(events.flatMap((e) => e.stores).filter((s) => s !== "all"))].sort();
  const filtered = events.filter((e) => (!type || e.type === type) && (!proposal || e.proposal_status === proposal) && (!store || e.stores.includes("all") || e.stores.includes(storeKey(store))));
  const listed = filtered.filter((e) => (selected ? onDate(e, selected) : inMonths(e, from, last)));

  const setRange = (a: string, b: string) => {
    if (!a || !b) return;
    const end = b < a ? a : b > addMonths(a, MAX_MONTHS - 1) ? addMonths(a, MAX_MONTHS - 1) : b;
    setFrom(a); setTo(end); setSelected("");
  };
  const openForm = (e: CalendarEvent | null) => { setEditing(e); setError(""); setModal(true); };

  const save = async (v: EventInput) => {
    setSaving(true);
    setError("");
    try {
      await saveEvent(v, editing?.id);
      setModal(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!removing) return;
    setSaving(true);
    try {
      await removeEvent(removing.id);
      await load();
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Gagal menghapus");
    } finally {
      setSaving(false);
      setRemoving(null);
    }
  };

  const cols = months.length === 1 ? "mx-auto max-w-xl grid-cols-1" : months.length === 2 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Kalender Offline</h1>
          <p className="text-xs text-gray-500">Jadwal event, stock opname, meeting, dan kegiatan lainnya.</p>
        </div>
        {canManage && <Button icon={Plus} onClick={() => openForm(null)}>Tambah jadwal</Button>}
      </div>

      <div className="modal-solid space-y-3 rounded-xl border border-gray-200 bg-white p-3">
        <div className="flex flex-wrap gap-2">
          {QUICK.map((q) => {
            const end = addMonths(thisMonth, q.n - 1);
            const on = from === thisMonth && to === end;
            return <button key={q.n} type="button" onClick={() => setRange(thisMonth, end)} className={`min-h-[36px] rounded-lg border px-3 text-xs font-medium ${on ? "border-primary bg-primary text-[#ffffff]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{q.label}</button>;
          })}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
          <label className="flex min-w-0 flex-col text-[11px] text-gray-500">Dari bulan<input type="month" value={from} onChange={(e) => setRange(e.target.value, to < e.target.value ? e.target.value : to)} className={field} /></label>
          <label className="flex min-w-0 flex-col text-[11px] text-gray-500">Sampai bulan<input type="month" value={to} min={from} onChange={(e) => setRange(from, e.target.value)} className={field} /></label>
          <label className="flex min-w-0 flex-col text-[11px] text-gray-500">Jenis<select value={type} onChange={(e) => setType(e.target.value)} className={field}><option value="">Semua jenis</option>{EVENT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
          <label className="flex min-w-0 flex-col text-[11px] text-gray-500">Status proposal<select value={proposal} onChange={(e) => setProposal(e.target.value)} className={field}><option value="">Semua</option>{PROPOSAL_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
          <label className="flex min-w-0 flex-col text-[11px] text-gray-500">Toko<select value={store} onChange={(e) => setStore(e.target.value)} className={`${field} capitalize`}><option value="">Semua</option>{stores.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-gray-500">
          {EVENT_TYPES.map((t) => <span key={t.key} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />{t.label}</span>)}
          <span>Garis putus-putus = proposal masih Direspon/Nego · Abu-abu = Batal/Not Join</span>
        </div>
      </div>

      {loadError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{loadError}</p>}
      {loading ? (
        <p className="py-10 text-center text-sm text-gray-400">Memuat kalender…</p>
      ) : (
        <>
          <div className={`grid gap-3 ${cols}`}>
            {months.map((m) => <MonthGrid key={m} month={m} events={filtered} today={today} selected={selected} compact={months.length > 3} onSelect={setSelected} />)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-800">{selected ? `Jadwal tanggal ${Number(selected.slice(8))}/${Number(selected.slice(5, 7))}/${selected.slice(0, 4)}` : "Daftar jadwal"}</h2>
            {selected && <button type="button" onClick={() => setSelected("")} className="min-h-[36px] rounded-lg border border-gray-200 px-3 text-xs text-gray-600">Tampilkan semua</button>}
          </div>
          <EventList events={listed} today={today} fromMonth={selected ? selected.slice(0, 7) : from} canManage={canManage} onEdit={openForm} onDelete={setRemoving} />
        </>
      )}

      <EventModal open={modal} event={editing} defaultDate={selected || today} saving={saving} error={error} onClose={() => setModal(false)} onSave={save} />
      <ConfirmationDialog open={!!removing} title="Hapus jadwal?" description={removing ? `${removing.title} (${dateText(removing)}) tidak akan tampil lagi di kalender.` : ""} loading={saving} onConfirm={remove} onCancel={() => setRemoving(null)} />
    </div>
  );
}
