"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { Button } from "@/components/shared/Button";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { EventModal } from "@/components/calendar/EventModal";
import { dateText, storeText, PHASE_CLASS } from "@/components/calendar/EventList";
import { useCalendar } from "@/components/calendar/useCalendar";
import { eventColor, isOff, optionLabel, phaseOf, typeMeta, BENEFITS, PHASE_LABEL, PROPOSAL_STATUSES, type EventInput } from "@/lib/calendar";
import { todayWib } from "@/lib/storeReport";

const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const card = "modal-solid rounded-xl border border-gray-200 bg-white p-4 md:p-5";

function Rows({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  const filled = rows.filter(([, v]) => v);
  if (!filled.length) return null;
  return (
    <section className={card}>
      <h2 className="mb-3 text-sm font-semibold text-gray-800">{title}</h2>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {filled.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-gray-400">{k}</dt><dd className="break-words text-gray-800 [overflow-wrap:anywhere]">{v}</dd></div>)}
      </dl>
    </section>
  );
}

export default function CalendarDetailPage() {
  useSessionGuard();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { events, canManage, loading, loadError, setLoadError, save, remove } = useCalendar();
  const [back, setBack] = useState("/calendar");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Kembali ke kalender dengan filter terakhir.
  useEffect(() => { setBack(`/calendar${sessionStorage.getItem("calendarQuery") || ""}`); }, []);

  const e = events.find((x) => x.id === id) || null;
  const today = todayWib();

  const onSave = async (v: EventInput) => {
    setBusy(true); setError("");
    try { await save(v, id); setEditing(false); }
    catch (err) { setError(err instanceof Error ? err.message : "Gagal menyimpan"); }
    finally { setBusy(false); }
  };
  const onRemove = async () => {
    setBusy(true);
    try { await remove(id); router.push(back); }
    catch (err) { setLoadError(err instanceof Error ? err.message : "Gagal menghapus"); setConfirm(false); setBusy(false); }
  };

  const phase = e && phaseOf(e, today);
  const time = e ? [e.start_time, e.end_time].filter(Boolean).join(" – ") : "";
  const days = e ? Math.round((Date.parse(e.end_date) - Date.parse(e.start_date)) / 86_400_000) + 1 : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <Link href={back} className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-gray-600 hover:underline"><ArrowLeft className="h-4 w-4" />Kembali ke kalender</Link>
      {loadError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{loadError}</p>}
      {loading ? (
        <p className="py-10 text-center text-sm text-gray-400">Memuat jadwal…</p>
      ) : !e || !phase ? (
        !loadError && <p className={`${card} text-center text-sm text-gray-500`}>Jadwal tidak ditemukan, sudah dihapus, atau bukan untuk toko Anda.</p>
      ) : (
        <>
          <header className={`${card} border-l-4`} style={{ borderLeftColor: eventColor(e) }}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#ffffff]" style={{ backgroundColor: eventColor(e) }}>{typeMeta(e.type).label}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PHASE_CLASS[phase]}`}>{PHASE_LABEL[phase]}</span>
              {e.proposal_status && e.proposal_status !== "not_join" && <span className="rounded-full border border-gray-300 px-2 py-0.5 text-[11px] font-medium text-gray-600">{optionLabel(PROPOSAL_STATUSES, e.proposal_status)}</span>}
            </div>
            <h1 className={`mt-2 break-words text-xl font-bold text-gray-900 [overflow-wrap:anywhere] ${isOff(e) ? "line-through opacity-60" : ""}`}>{e.title}</h1>
            <p className="mt-1 text-sm text-gray-600">{dateText(e)} · {days} hari</p>
            {canManage && (
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" icon={Pencil} onClick={() => { setError(""); setEditing(true); }}>Edit</Button>
                <Button variant="danger" size="sm" icon={Trash2} onClick={() => setConfirm(true)}>Hapus</Button>
              </div>
            )}
          </header>

          <Rows title="Jadwal" rows={[
            ["Mulai", longDate(e.start_date)], ["Selesai", longDate(e.end_date)], ["Jam", time || "Seharian"],
            ["Toko", storeText(e)], ["Lokasi", e.location], ["PIC / Follow up", e.pic],
          ]} />
          <Rows title="Proposal event" rows={[
            ["Penyelenggara", e.organizer], ["Status proposal", optionLabel(PROPOSAL_STATUSES, e.proposal_status)], ["Keterangan / benefit", optionLabel(BENEFITS, e.benefit)],
            ["Harga", e.price], ["Tanggal masuk proposal", e.proposal_date && longDate(e.proposal_date)], ["Nama pengirim", e.sender_name],
            ["Nomor WA", e.sender_phone && <a href={`https://wa.me/${e.sender_phone}`} target="_blank" rel="noopener noreferrer" className="underline">{e.sender_phone}</a>],
          ]} />

          {e.description && (
            <section className={card}>
              <h2 className="mb-2 text-sm font-semibold text-gray-800">Deskripsi / keterangan</h2>
              <p className="whitespace-pre-line break-words text-sm text-gray-700 [overflow-wrap:anywhere]">{e.description}</p>
            </section>
          )}
          <section className={card}>
            <h2 className="mb-2 text-sm font-semibold text-gray-800">Link pendukung</h2>
            {e.links.length === 0 ? <p className="text-sm text-gray-400">Belum ada link.</p> : (
              <ul className="space-y-2">
                {e.links.map((l, i) => (
                  <li key={i}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-start gap-2.5 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
                      <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
                      <span className="min-w-0"><span className="block break-all text-sm font-medium text-gray-800">{l.label}</span><span className="block truncate text-xs text-gray-400">{l.url}</span></span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {e.created_by && <p className="text-[11px] text-gray-400">Dibuat oleh {e.created_by} · {e.created_at}{e.update_at && e.update_at !== e.created_at ? ` · diubah oleh ${e.update_by} · ${e.update_at}` : ""}</p>}
        </>
      )}

      <EventModal open={editing} event={e} defaultDate={today} saving={busy} error={error} onClose={() => setEditing(false)} onSave={onSave} />
      <ConfirmationDialog open={confirm} title="Hapus jadwal?" description={e ? `${e.title} (${dateText(e)}) tidak akan tampil lagi di kalender.` : ""} loading={busy} onConfirm={onRemove} onCancel={() => setConfirm(false)} />
    </div>
  );
}
