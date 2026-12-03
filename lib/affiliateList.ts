import { dateRange } from "./affiliateDate";
import type { MasterAffiliate } from "@/types";

// Filter List Affiliate (logika murni). Instansi & pekerjaan diisi bebas lewat Google Form, jadi pilihan filter
// dikelompokkan tanpa membedakan huruf besar/spasi, plus ejaan pekerjaan yang jelas sama.
const JOB_ALIASES: Record<string, string> = {
  securty: "security", satpam: "security", staf: "staff", fronliner: "frontliner", cs: "customer service",
};
export const flat = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
export const jobKey = (v: unknown) => JOB_ALIASES[flat(v)] || flat(v);
export const titleCase = (s: string) => s.replace(/(^|[\s(/.-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

// affliate_register = "dd/mm/yyyy h:mm:ss" (stempel Google Form) → "yyyy-mm-dd hh:mm:ss" agar bisa diurutkan.
export function registerStamp(v: unknown): string {
  const m = String(v ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/);
  if (!m) return "";
  const p = (s: string | undefined) => (s || "0").padStart(2, "0");
  return `${m[3]}-${p(m[2])}-${p(m[1])} ${p(m[4])}:${p(m[5])}:${p(m[6])}`;
}

export interface AffiliateFilter { q: string; store: string; job: string; instantion: string; from: string; to: string }

export function filterAffiliates(list: MasterAffiliate[], f: AffiliateFilter): MasterAffiliate[] {
  const q = flat(f.q), inst = flat(f.instantion);
  const range = dateRange(f.from, f.to);
  return list
    .filter((a) =>
      (!q || [a.affiliate_name, a.affiliate_code, a.affiliate_email, a.affiliate_number, a.affiliate_instantion, a.affiliate_job, a.affiliate_store].some((v) => flat(v).includes(q))) &&
      (!f.store || flat(a.affiliate_store) === f.store) &&
      (!f.job || jobKey(a.affiliate_job) === f.job) &&
      (!inst || flat(a.affiliate_instantion).includes(inst)) &&
      range.includes(registerStamp(a.affliate_register).slice(0, 10)))
    .sort((a, b) => registerStamp(b.affliate_register).localeCompare(registerStamp(a.affliate_register))); // terbaru di atas
}

// Pilihan dropdown dari data yang ada, dengan jumlahnya (terbanyak dulu).
export function options(list: MasterAffiliate[], field: "affiliate_store" | "affiliate_job" | "affiliate_instantion") {
  const count = new Map<string, number>();
  for (const a of list) {
    const k = field === "affiliate_job" ? jobKey(a[field]) : flat(a[field]);
    if (k) count.set(k, (count.get(k) || 0) + 1);
  }
  return [...count].map(([key, n]) => ({ key, label: titleCase(key), n })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}

// Nomor WA affiliate (isian Google Form) → 628…; "" bila jelas bukan nomor seluler Indonesia.
export function waNumber(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.startsWith("620")) d = `62${d.slice(3)}`;
  else if (d.startsWith("0")) d = `62${d.slice(1)}`;
  else if (d.startsWith("8")) d = `62${d}`;
  return /^628\d{7,12}$/.test(d) ? d : "";
}

export function affiliateMessage(a: Pick<MasterAffiliate, "affiliate_name" | "affiliate_code">, store: { name: string; address: string }, dashboardUrl = ""): string {
  const name = titleCase(flat(a.affiliate_name));
  return [
    `Halo Kak ${name || ""}`.trim() + ",",
    "",
    "Terima kasih sudah mendaftar sebagai affiliate Torch. Berikut kode affiliate Kakak:",
    "",
    `*${String(a.affiliate_code || "").trim()}*`,
    "",
    store.name ? `Kode vouchernya bisa diklaim di Store ${store.name}${store.address ? ` (${store.address})` : ""}.` : null,
    // Halaman publik /affiliator: masuk dengan email atau no. telepon yang didaftarkan + kode affiliate.
    ...(dashboardUrl ? ["", "Cek order dan komisi Kakak di Affiliate Dashboard:", dashboardUrl, "Login pakai email atau nomor HP yang didaftarkan, lalu isi kode affiliate di atas."] : []),
  ].filter((line) => line !== null).join("\n").trim();
}

export function affiliateWaLink(a: Pick<MasterAffiliate, "affiliate_name" | "affiliate_code" | "affiliate_number">, store: { name: string; address: string }, dashboardUrl = ""): string {
  const to = waNumber(a.affiliate_number);
  return to && String(a.affiliate_code || "").trim() ? `https://wa.me/${to}?text=${encodeURIComponent(affiliateMessage(a, store, dashboardUrl))}` : "";
}
