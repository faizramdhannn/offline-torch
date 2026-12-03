"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { GlassCard } from "@/components/shared/GlassCard";
import { Button } from "@/components/shared/Button";
import { Modal } from "@/components/shared/Modal";
import { Pagination } from "@/components/shared/Pagination";
import { CLAIM_STATUSES, isFinal, statusLabel, type ClaimRow, type ClaimStatus } from "@/lib/affiliateClaim";

type Claim = ClaimRow & { store: string; registered_phone: string; holder_ok: boolean; due_date: string };
const PER_PAGE = 20;
const rupiah = (v: unknown) => `Rp${Number(v || 0).toLocaleString("id-ID")}`;
const field = "min-w-0 rounded border border-gray-300 px-2 py-1.5 text-xs";
const BADGE: Record<string, string> = { diajukan: "bg-amber-100 text-amber-800", diproses: "bg-blue-100 text-blue-800", ditransfer: "bg-green-100 text-green-700", ditolak: "bg-red-100 text-red-600" };

export function ClaimTab({ showMessage }: { showMessage: (m: string, t: "success" | "error") => void }) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<{ claim: Claim; status: ClaimStatus } | null>(null);
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const [proof, setProof] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/affiliate/claims", { cache: "no-cache" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setClaims(data.claims || []);
      setCanManage(!!data.canManage);
    } catch (e) {
      showMessage(e instanceof Error && e.message ? e.message : "Gagal memuat klaim", "error");
    } finally {
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const s = q.trim().toLowerCase();
  const filtered = claims.filter((c) => (!status || c.status === status) && (!s || [c.claim_id, c.affiliate_name, c.affiliate_code, c.store, c.account_holder].some((v) => v.toLowerCase().includes(s))));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const current = Math.min(page, totalPages);
  const shown = filtered.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  const open = (claim: Claim, next: ClaimStatus) => { setAction({ claim, status: next }); setNote(""); setProof(""); setDate(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)); };
  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      const res = await fetch("/api/affiliate/claims", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claim_id: action.claim.claim_id, status: action.status, note, transfer_date: date, transfer_proof: proof }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAction(null);
      showMessage("Status klaim diperbarui", "success");
      await load();
    } catch (e) {
      showMessage(e instanceof Error && e.message ? e.message : "Gagal mengubah klaim", "error");
    } finally {
      setSaving(false);
    }
  };

  // Excel untuk Finance (mengikuti filter di layar); nomor rekening tetap teks agar angka nol tidak hilang.
  const exportXlsx = async () => {
    const XLSX = await import("xlsx");
    const rows = filtered.map((c) => ({
      "No. Klaim": c.claim_id, "Tanggal Pengajuan": c.created_at, "Batas Proses": c.due_date, Status: statusLabel(c.status), Toko: c.store,
      "Kode Affiliate": c.affiliate_code, Nama: c.affiliate_name, "WhatsApp Aktif": c.whatsapp, Email: c.email, Bank: c.bank_name,
      "Nomor Rekening": c.account_number, "Nama Pemilik Rekening": c.account_holder, "Jumlah Order": Number(c.order_count), "Nilai Transaksi": Number(c.total_value),
      Komisi: Number(c.total_commission), "Tanggal Transfer": c.transfer_date, Catatan: c.note,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Klaim");
    XLSX.writeFile(wb, `klaim-affiliate-${new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)}.xlsx`);
  };

  if (loading) return <div className="p-8 text-center text-sm text-gray-500">Loading...</div>;
  return (
    <div className="space-y-3">
      <GlassCard className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Cari nama, kode, toko, atau no. klaim" className={`${field} w-full sm:w-72`} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={field}>
          <option value="">Semua status</option>
          {CLAIM_STATUSES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        <span className="text-xs text-gray-500">{filtered.length} klaim · {rupiah(filtered.reduce((n, c) => n + Number(c.total_commission), 0))}</span>
        {canManage && <Button size="sm" variant="outline" icon={Download} onClick={exportXlsx} disabled={!filtered.length}>Export Finance</Button>}
      </GlassCard>

      {shown.length === 0 && <GlassCard className="p-8 text-center text-sm text-gray-500">Belum ada klaim.</GlassCard>}
      {shown.map((c) => (
        <GlassCard key={c.claim_id} className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-gray-900">{c.affiliate_name} <span className="font-normal text-gray-500">· {c.affiliate_code}{c.store ? ` · ${c.store}` : ""}</span></p>
              <p className="break-all text-[11px] text-gray-400">{c.claim_id} · {c.created_at}</p>
            </div>
            <div className="text-right">
              <p className="text-base font-bold text-gray-900">{rupiah(c.total_commission)}</p>
              <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[c.status] || "bg-gray-100 text-gray-600"}`}>{statusLabel(c.status)}</span>
            </div>
          </div>
          <div className="grid gap-1 text-xs text-gray-600 sm:grid-cols-2">
            <p className="break-words">{c.bank_name} <span className="font-mono">{c.account_number}</span> a.n. {c.account_holder}</p>
            <p className="break-all">{c.whatsapp} · {c.email}</p>
            <p>{c.order_count} order · transaksi {rupiah(c.total_value)}</p>
            <p>{isFinal(c.status) ? (c.transfer_date ? `Ditransfer ${c.transfer_date}` : "") : `Batas proses ${c.due_date}`}</p>
          </div>
          {!c.holder_ok && <p className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800">Nama pemilik rekening berbeda dengan nama affiliate. Konfirmasi dulu sebelum transfer.</p>}
          {c.note && <p className="break-words text-[11px] text-gray-500">Catatan: {c.note}</p>}
          <div className="flex flex-wrap gap-2">
            {/^https?:\/\//i.test(c.transfer_proof) && <a href={c.transfer_proof} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-lg border border-gray-200 px-3 text-xs">Bukti transfer</a>}
            {canManage && !isFinal(c.status) && (
              <>
                {c.registered_phone && <a href={`https://wa.me/${c.registered_phone}?text=${encodeURIComponent(`Halo Kak ${c.affiliate_name}, kami menerima klaim komisi ${rupiah(c.total_commission)} (${c.claim_id}) ke rekening ${c.bank_name} berakhiran ${c.account_number.slice(-4)} a.n. ${c.account_holder}. Apakah benar Kakak yang mengajukan?`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-green-600 px-3 text-xs text-green-700"><MessageCircle className="h-3.5 w-3.5" />Konfirmasi WA</a>}
                {c.status === "diajukan" && <Button size="sm" variant="outline" onClick={() => open(c, "diproses")}>Proses</Button>}
                <Button size="sm" onClick={() => open(c, "ditransfer")}>Sudah ditransfer</Button>
                <Button size="sm" variant="danger" onClick={() => open(c, "ditolak")}>Tolak</Button>
              </>
            )}
          </div>
        </GlassCard>
      ))}
      <Pagination currentPage={current} totalPages={totalPages} onPageChange={setPage} rangeLabel={`Menampilkan ${(current - 1) * PER_PAGE + 1}–${(current - 1) * PER_PAGE + shown.length} dari ${filtered.length}`} />

      <Modal open={!!action} onClose={() => setAction(null)} title={action ? `Ubah ke ${statusLabel(action.status)}` : ""} description={action ? `${action.claim.affiliate_name} · ${rupiah(action.claim.total_commission)}` : ""}
        footer={<Button onClick={submit} loading={saving} className="w-full justify-center">Simpan</Button>}>
        <div className="space-y-3 text-sm">
          {action?.status === "ditransfer" && (
            <>
              <label className="block text-xs text-gray-600">Tanggal transfer<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} mt-1 w-full`} /></label>
              <label className="block text-xs text-gray-600">Link bukti transfer (opsional)<input value={proof} onChange={(e) => setProof(e.target.value)} placeholder="https://..." className={`${field} mt-1 w-full`} /></label>
            </>
          )}
          <label className="block text-xs text-gray-600">{action?.status === "ditolak" ? "Alasan penolakan (terlihat oleh affiliate)" : "Catatan (opsional)"}<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1 w-full`} /></label>
          {action && isFinal(action.status) && <p className="text-[11px] text-amber-700">Status ini final dan tidak bisa diubah lagi.</p>}
        </div>
      </Modal>
    </div>
  );
}
