"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Plus, X } from "lucide-react";
import { Modal } from "@/components/shared/Modal";
import { Button } from "@/components/shared/Button";
import { TORCH_STORES } from "@/components/invoice/shared";
import { BENEFITS, EVENT_STATUSES, EVENT_TYPES, PROPOSAL_STATUSES, storeKey, type CalendarEvent, type EventInput } from "@/lib/calendar";

const STORES = TORCH_STORES.map((s) => ({ key: storeKey(s), label: s.replace(/^Torch /, "") })).concat({ key: "tambun", label: "Tambun" }, { key: "medan", label: "Medan" });
const label = "mb-1 block text-xs font-medium text-gray-600";
const input = "w-full min-w-0 rounded-lg border border-gray-200 px-3 py-2 text-sm";

const blank = (date: string): EventInput => ({
  title: "", type: "event", start_date: date, end_date: date, start_time: "", end_time: "", stores: ["all"],
  location: "", pic: "", description: "", links: [], status: "terjadwal",
  proposal_date: "", organizer: "", price: "", benefit: "", sender_name: "", sender_phone: "", proposal_status: "",
});

export function EventModal({ open, event, defaultDate, saving, error, onClose, onSave }: {
  open: boolean; event: CalendarEvent | null; defaultDate: string; saving: boolean; error: string;
  onClose: () => void; onSave: (v: EventInput) => void;
}) {
  const [v, setV] = useState<EventInput>(blank(defaultDate));
  useEffect(() => {
    if (open) setV(event ? { ...event, stores: [...event.stores], links: event.links.map((l) => ({ ...l })) } : blank(defaultDate));
  }, [open, event, defaultDate]);
  const set = (p: Partial<EventInput>) => setV((x) => ({ ...x, ...p }));
  const all = v.stores.includes("all");
  const toggleStore = (k: string) => {
    const cur = v.stores.filter((s) => s !== "all");
    set({ stores: cur.includes(k) ? cur.filter((s) => s !== k) : [...cur, k] });
  };
  const chip = (on: boolean) => `min-h-[36px] rounded-lg border px-3 text-xs font-medium ${on ? "border-primary bg-primary text-[#ffffff]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`;

  return (
    <Modal
      open={open} onClose={onClose} icon={CalendarDays} title={event ? "Edit jadwal" : "Tambah jadwal"}
      footer={<>
        <Button variant="secondary" onClick={onClose} className="flex-1 justify-center">Batal</Button>
        <Button onClick={() => onSave(v)} loading={saving} className="flex-1 justify-center">Simpan</Button>
      </>}
    >
      <div className="space-y-3">
        <div><label className={label}>Judul <span className="text-red-500">*</span></label><input value={v.title} onChange={(e) => set({ title: e.target.value })} className={input} /></div>
        <div>
          <label className={label}>Jenis <span className="text-red-500">*</span></label>
          <div className="flex flex-wrap gap-2">{EVENT_TYPES.map((t) => <button key={t.key} type="button" onClick={() => set({ type: t.key })} className={chip(v.type === t.key)}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />{t.label}</button>)}</div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={label}>Tanggal mulai <span className="text-red-500">*</span></label><input type="date" value={v.start_date} onChange={(e) => set({ start_date: e.target.value, end_date: v.end_date < e.target.value ? e.target.value : v.end_date })} className={input} /></div>
          <div><label className={label}>Tanggal selesai</label><input type="date" value={v.end_date} min={v.start_date} onChange={(e) => set({ end_date: e.target.value })} className={input} /></div>
          <div><label className={label}>Jam mulai</label><input type="time" value={v.start_time} onChange={(e) => set({ start_time: e.target.value })} className={input} /></div>
          <div><label className={label}>Jam selesai</label><input type="time" value={v.end_time} onChange={(e) => set({ end_time: e.target.value })} className={input} /></div>
        </div>
        <div>
          <label className={label}>Toko <span className="text-red-500">*</span></label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => set({ stores: all ? [] : ["all"] })} className={chip(all)}>Semua toko</button>
            {STORES.map((s) => <button key={s.key} type="button" onClick={() => toggleStore(s.key)} className={chip(!all && v.stores.includes(s.key))}>{s.label}</button>)}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={label}>Lokasi</label><input value={v.location} onChange={(e) => set({ location: e.target.value })} className={input} /></div>
          <div><label className={label}>PIC / Follow up</label><input value={v.pic} onChange={(e) => set({ pic: e.target.value })} className={input} /></div>
        </div>
        {v.type === "event" && (
          <fieldset className="space-y-3 rounded-lg border border-gray-200 p-3">
            <legend className="px-1 text-xs font-semibold text-gray-700">Proposal event (opsional)</legend>
            <div>
              <label className={label}>Status proposal</label>
              <div className="flex flex-wrap gap-2">{PROPOSAL_STATUSES.map((s) => <button key={s.key} type="button" onClick={() => set({ proposal_status: v.proposal_status === s.key ? "" : s.key })} className={chip(v.proposal_status === s.key)}>{s.label}</button>)}</div>
            </div>
            <div>
              <label className={label}>Keterangan / benefit</label>
              <div className="flex flex-wrap gap-2">{BENEFITS.map((s) => <button key={s.key} type="button" onClick={() => set({ benefit: v.benefit === s.key ? "" : s.key })} className={chip(v.benefit === s.key)}>{s.label}</button>)}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={label}>Penyelenggara</label><input value={v.organizer || ""} onChange={(e) => set({ organizer: e.target.value })} className={input} /></div>
              <div><label className={label}>Harga</label><input value={v.price || ""} placeholder="10.000.000 atau Sharing margin" onChange={(e) => set({ price: e.target.value })} className={input} /></div>
              <div><label className={label}>Tanggal masuk proposal</label><input type="date" value={v.proposal_date || ""} onChange={(e) => set({ proposal_date: e.target.value })} className={input} /></div>
              <div><label className={label}>Nama pengirim</label><input value={v.sender_name || ""} onChange={(e) => set({ sender_name: e.target.value })} className={input} /></div>
              <div><label className={label}>Nomor WA pengirim</label><input inputMode="tel" value={v.sender_phone || ""} onChange={(e) => set({ sender_phone: e.target.value })} className={input} /></div>
            </div>
          </fieldset>
        )}
        <div><label className={label}>Deskripsi / keterangan</label><textarea rows={3} value={v.description} onChange={(e) => set({ description: e.target.value })} className={input} /></div>
        <div>
          <label className={label}>Link pendukung (proposal, rundown, laporan)</label>
          <div className="space-y-2">
            {v.links.map((l, i) => (
              <div key={i} className="flex gap-2">
                <input placeholder="Label" value={l.label} onChange={(e) => set({ links: v.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className={`${input} !w-28 shrink-0`} />
                <input placeholder="https://..." inputMode="url" value={l.url} onChange={(e) => set({ links: v.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} className={input} />
                <button type="button" aria-label="Hapus link" onClick={() => set({ links: v.links.filter((_, j) => j !== i) })} className="flex w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-400"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {v.links.length < 10 && <button type="button" onClick={() => set({ links: [...v.links, { label: v.links.length ? "" : "Proposal", url: "" }] })} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-dashed border-gray-300 px-3 text-xs text-gray-600"><Plus className="h-3.5 w-3.5" />Tambah link</button>}
          </div>
        </div>
        <div>
          <label className={label}>Status</label>
          <div className="flex flex-wrap gap-2">{EVENT_STATUSES.map((s) => <button key={s.key} type="button" onClick={() => set({ status: s.key })} className={chip(v.status === s.key)}>{s.label}</button>)}</div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
