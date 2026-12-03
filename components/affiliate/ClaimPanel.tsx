"use client";

import { useState } from "react";
import { Modal } from "@/components/shared/Modal";
import { Button } from "@/components/shared/Button";
import { MIN_COMMISSION, PROCESS_WORKDAYS, statusLabel } from "@/lib/affiliateClaim";
import { CONTACT_EMAIL, CONTACT_WA, PRIVACY, TERMS, type Doc } from "@/lib/affiliateTerms";

export interface ClaimInfo {
  commission: number; order_count: number; eligible: boolean;
  history: { claim_id: string; created_at: string; total_commission: string; status: string; bank_name: string; account: string; note: string; transfer_date: string }[];
}

const rupiah = (v: number) => `Rp${Math.round(v || 0).toLocaleString("id-ID")}`;
const input = "w-full min-w-0 rounded-lg border border-gray-200 bg-[#ffffff] px-3 py-2.5 text-sm text-gray-900";
const label = "mb-1 block text-xs font-medium text-gray-600";

export function ClaimPanel({ info, identifier, code, email, phone, name, onDone }: {
  info: ClaimInfo; identifier: string; code: string; email: string; phone: string; name: string; onDone: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [form, setForm] = useState({ whatsapp: phone, email, bank_name: "", account_number: "", account_holder: name });
  const [accept, setAccept] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      const res = await fetch("/api/affiliate/public/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, identifier, affiliate_code: code, accept_terms: accept }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengajukan klaim");
      setOpen(false);
      setDone(`Klaim ${data.claim_id} sebesar ${rupiah(data.total_commission)} sudah diajukan. Diproses maksimal ${PROCESS_WORKDAYS} hari kerja.`);
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengajukan klaim");
    } finally {
      setSending(false);
    }
  };

  const docLink = (d: Doc, text: string) => <button type="button" onClick={() => setDoc(d)} className="font-semibold text-[#0e7490] underline">{text}</button>;

  return (
    <div className="mb-5 space-y-3 rounded-xl border border-gray-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Komisi bisa diklaim</p>
          <p className="text-lg font-bold text-gray-900">{rupiah(info.commission)}</p>
          <p className="text-xs text-gray-500">{info.order_count} order belum diklaim · minimal {rupiah(MIN_COMMISSION)}</p>
        </div>
        <Button onClick={() => { setError(""); setDone(""); setOpen(true); }} disabled={!info.eligible}>Klaim komisi</Button>
      </div>
      {!info.eligible && <p className="text-xs text-amber-700">Kurang {rupiah(MIN_COMMISSION - info.commission)} lagi untuk bisa diklaim.</p>}
      {done && <p className="rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700">{done}</p>}
      <p className="text-xs text-gray-500">{docLink(TERMS, "Syarat & Ketentuan")} · {docLink(PRIVACY, "Kebijakan Privasi")}</p>

      {info.history.length > 0 && (
        <ul className="space-y-2 border-t border-gray-100 pt-3">
          {info.history.map((c) => (
            <li key={c.claim_id} className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
              <div className="flex justify-between gap-2"><span className="font-semibold text-gray-900">{rupiah(Number(c.total_commission))}</span><span className="font-semibold">{statusLabel(c.status)}</span></div>
              <p className="break-all">{c.claim_id} · diajukan {c.created_at.slice(0, 10)}</p>
              <p>{c.bank_name} {c.account}{c.transfer_date ? ` · ditransfer ${c.transfer_date}` : ""}</p>
              {c.status === "ditolak" && c.note && <p className="text-red-600">Alasan: {c.note}</p>}
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Klaim komisi" description={`${rupiah(info.commission)} dari ${info.order_count} order`}>
        <form onSubmit={submit} className="space-y-3">
          <div><label className={label}>Nama</label><input value={name} readOnly className={`${input} text-gray-500`} /></div>
          <div><label className={label}>No. WhatsApp aktif</label><input required inputMode="tel" value={form.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} className={input} /></div>
          <div><label className={label}>Email</label><input required type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} className={input} /></div>
          <div><label className={label}>Nama bank</label><input required list="claim-banks" value={form.bank_name} onChange={(e) => set({ bank_name: e.target.value })} className={input} />
            <datalist id="claim-banks">{["BCA", "Mandiri", "BRI", "BNI", "BSI", "CIMB Niaga", "BTN", "Permata", "Bank Jago", "SeaBank"].map((b) => <option key={b} value={b} />)}</datalist></div>
          <div><label className={label}>Nomor rekening</label><input required inputMode="numeric" value={form.account_number} onChange={(e) => set({ account_number: e.target.value })} className={input} /></div>
          <div><label className={label}>Nama pemilik rekening</label><input required value={form.account_holder} onChange={(e) => set({ account_holder: e.target.value })} className={input} /><p className="mt-1 text-[11px] text-gray-400">Harus atas nama Anda sendiri.</p></div>
          <div className="flex items-start gap-2 text-xs text-gray-700">
            <input id="claim-accept" type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
            <span><label htmlFor="claim-accept">Saya menyetujui </label>{docLink(TERMS, "Syarat & Ketentuan")} dan {docLink(PRIVACY, "Kebijakan Privasi")}.</span>
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
          <Button type="submit" loading={sending} disabled={!accept} className="w-full justify-center">Ajukan klaim</Button>
        </form>
      </Modal>

      {/* Popup dokumen: di atas modal klaim (z-[70]). */}
      {doc && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={(e) => e.target === e.currentTarget && setDoc(null)}>
          <div role="dialog" aria-modal="true" aria-label={doc.title} className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-[#ffffff] text-gray-800 shadow-2xl">
            <h2 className="border-b border-gray-100 px-5 py-4 text-sm font-bold">{doc.title}</h2>
            <ol className="list-decimal space-y-2.5 overflow-y-auto px-5 py-4 pl-9 text-xs leading-relaxed">
              {doc.items.map(([t, v]) => <li key={t}><b>{t}.</b> {v}</li>)}
            </ol>
            <div className="space-y-2 border-t border-gray-100 px-5 py-3">
              <p className="text-[11px] text-gray-500">Kontak: <a className="underline" href={`https://wa.me/${CONTACT_WA}`} target="_blank" rel="noopener noreferrer">WhatsApp Torch</a> · <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
              <Button onClick={() => setDoc(null)} className="w-full justify-center">Tutup</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
