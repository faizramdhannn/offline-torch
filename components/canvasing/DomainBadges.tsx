"use client";

import { cn } from "@/lib/utils";

// ── Status metadata ──────────────────────────────────────────────────────────

export const STATUS_META: Record<string, { color: string; badge: string; dot: string }> = {
  Interested:           { color: "#3B82F6", badge: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200",      dot: "bg-blue-400" },
  "Document Submitted": { color: "#8B5CF6", badge: "bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-200", dot: "bg-purple-400" },
  "Waiting Approval":   { color: "#F59E0B", badge: "bg-yellow-50 text-yellow-700 ring-1 ring-inset ring-yellow-200", dot: "bg-yellow-400" },
  "Follow Up":          { color: "#06B6D4", badge: "bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200",       dot: "bg-cyan-400" },
  Deal:                 { color: "#10B981", badge: "bg-green-50 text-green-700 ring-1 ring-inset ring-green-200",    dot: "bg-green-400" },
  Reject:               { color: "#EF4444", badge: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",          dot: "bg-red-400" },
  Cancel:               { color: "#6B7280", badge: "bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-200",      dot: "bg-gray-400" },
};

export const RESULT_STATUS_OPTIONS = [
  "Interested",
  "Document Submitted",
  "Waiting Approval",
  "Follow Up",
  "Deal",
  "Reject",
  "Cancel",
] as const;

// Pengertian tiap status (tampil di jendela keterangan & form entri). `when` = kapan status itu dipilih.
export const STATUS_INFO: Record<(typeof RESULT_STATUS_OPTIONS)[number], { meaning: string; when: string }> = {
  Interested:           { meaning: "Calon pelanggan tertarik dengan produk atau penawaran.", when: "Respons positif saat dikunjungi, tetapi belum ada dokumen yang dikirim." },
  "Document Submitted": { meaning: "Penawaran, proposal, atau katalog sudah diserahkan.", when: "Dokumen sudah diterima calon pelanggan dan sedang dipelajari." },
  "Waiting Approval":   { meaning: "Menunggu keputusan dari calon pelanggan.", when: "Pengajuan sedang diproses atasan, bagian pembelian, atau pemilik." },
  "Follow Up":          { meaning: "Perlu dihubungi atau dikunjungi lagi.", when: "Belum ada keputusan, atau PIC belum bisa ditemui. Tulis rencana tindak lanjut di Notes." },
  Deal:                 { meaning: "Sepakat: berhasil menjadi order atau kerja sama.", when: "Calon pelanggan sudah setuju membeli atau bekerja sama." },
  Reject:               { meaning: "Ditolak oleh calon pelanggan.", when: "Calon pelanggan menyatakan tidak berminat atau tidak setuju. Tulis alasannya di Notes." },
  Cancel:               { meaning: "Dibatalkan, prospek tidak dilanjutkan.", when: "Proses yang sudah berjalan dihentikan, misalnya acara batal atau pesanan diurungkan." },
};

// ── StatusBadge ──────────────────────────────────────────────────────────────

/**
 * Inline pill for a canvasing result status.
 * Shows a coloured dot + label.
 */
export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status];
  if (!meta) return <span className="text-xs text-gray-400">—</span>;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium",
        meta.badge
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", meta.dot)} />
      {status}
    </span>
  );
}

// ── StatusFilterPill ─────────────────────────────────────────────────────────

/**
 * Toggleable pill used in the list toolbar for status filtering.
 */
export function StatusFilterPill({
  status,
  active,
  onClick,
}: {
  status: string;
  active: boolean;
  onClick: () => void;
}) {
  const meta = STATUS_META[status];
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ring-1 ring-inset",
        active
          ? meta?.badge
          : "bg-white text-gray-500 ring-gray-200 hover:bg-gray-50"
      )}
    >
      {active && meta && (
        <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      )}
      {status}
    </button>
  );
}

// ── StatusSelectButton ────────────────────────────────────────────────────────

/**
 * Pilihan status di form Add/Edit: kartu berisi nama status + pengertiannya.
 */
export function StatusSelectButton({
  status,
  selected,
  onClick,
}: {
  status: (typeof RESULT_STATUS_OPTIONS)[number];
  selected: boolean;
  onClick: () => void;
}) {
  const meta = STATUS_META[status];
  const info = STATUS_INFO[status];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex flex-col items-start gap-1 rounded-xl px-3 py-2 text-left ring-1 ring-inset transition-colors",
        selected ? meta.badge : "bg-white text-gray-500 ring-gray-200 hover:bg-gray-50"
      )}
    >
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
        <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
        {status}
      </span>
      <span className="text-[11px] font-medium leading-snug text-gray-700">{info.meaning}</span>
      <span className="text-[10px] leading-snug text-gray-500">{info.when}</span>
    </button>
  );
}
