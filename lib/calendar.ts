// Kalender Offline: logika murni (tanpa DB/Sheets) — dipakai API, halaman, dan tes.
// Data di sheet `calender_offline` (SPREADSHEET_STORE), kolom A–Z sesuai CALENDAR_COLUMNS.

export const CALENDAR_SHEET = "calender_offline";
export const CALENDAR_COLUMNS = [
  "id", "title", "type", "start_date", "end_date", "start_time", "end_time", "store", "location", "pic",
  "description", "links", "status", "created_by", "created_at", "update_by", "update_at", "deleted_by", "deleted_at",
  // T–Z: detail proposal event (ditambahkan di ujung kanan agar A–S tidak bergeser)
  "proposal_date", "organizer", "price", "benefit", "sender_name", "sender_phone", "proposal_status",
] as const;

export const EVENT_TYPES = [
  { key: "event", label: "Event", color: "#2563eb" },
  { key: "stock_opname", label: "Stock Opname", color: "#ea580c" },
  { key: "meeting", label: "Meeting", color: "#7c3aed" },
  { key: "lainnya", label: "Lainnya", color: "#059669" },
] as const;
export const EVENT_STATUSES = [
  { key: "terjadwal", label: "Terjadwal" },
  { key: "selesai", label: "Selesai" },
  { key: "batal", label: "Batal" },
] as const;
export const BENEFITS = [
  { key: "sharing_profit", label: "Sharing Profit" },
  { key: "semi_barter", label: "Semi Barter" },
  { key: "full_rent", label: "Full Rent (Cash)" },
] as const;
export const PROPOSAL_STATUSES = [
  { key: "direspon", label: "Direspon" },
  { key: "nego", label: "Nego" },
  { key: "join", label: "Join" },
  { key: "not_join", label: "Not Join" },
] as const;
// Isian manual di sheet boleh berupa label ("Full Rent (Cash)", "Not Join"); yang tak dikenal dikosongkan.
export function matchOption(options: readonly { key: string; label: string }[], v: unknown): string {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const s = flat(String(v ?? ""));
  return (s && options.find((o) => flat(o.key) === s || flat(o.label) === s)?.key) || "";
}
export const optionLabel = (options: readonly { key: string; label: string }[], key: string) => options.find((o) => o.key === key)?.label || "";
// Nomor WA disimpan 62…; sheet lama sering menulis tanpa 0 di depan (812-…).
export function normalizePhone(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  if (!d) return "";
  return d.startsWith("62") ? d : `62${d.replace(/^0+/, "")}`;
}
export const isOff = (e: { status: string; proposal_status?: string }) => e.status === "batal" || e.proposal_status === "not_join";
export const isTentative = (e: { status: string; proposal_status?: string }) => !isOff(e) && (e.proposal_status === "direspon" || e.proposal_status === "nego");
export const CANCEL_COLOR = "#9ca3af";
export const MAX_MONTHS = 12;

export type CalendarRow = Record<(typeof CALENDAR_COLUMNS)[number], string>;
export interface EventLink { label: string; url: string }
export interface CalendarEvent {
  id: string; title: string; type: string; start_date: string; end_date: string; start_time: string; end_time: string;
  stores: string[]; // ["all"] = semua toko
  location: string; pic: string; description: string; links: EventLink[]; status: string;
  created_by: string; created_at: string; update_by: string; update_at: string;
  proposal_date: string; organizer: string; price: string; benefit: string; sender_name: string; sender_phone: string; proposal_status: string;
}

export const typeMeta = (key: string) => EVENT_TYPES.find((t) => t.key === key) || EVENT_TYPES[3];
export const eventColor = (e: { type: string; status: string; proposal_status?: string }) => (isOff(e) ? CANCEL_COLOR : typeMeta(e.type).color);

const pad = (n: number) => String(n).padStart(2, "0");
// Sheet bisa diisi manual: terima YYYY-MM-DD atau D/M/YYYY. Selain itu dianggap tidak sah ("").
export function normalizeDate(v: unknown): string {
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y = 0, mo = 0, d = 0;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else return "";
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : "";
}
export function normalizeTime(v: unknown): string {
  const m = String(v ?? "").trim().match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${pad(+m[1])}:${m[2]}` : "";
}

// Kolom links: "Proposal|https://... ; Rundown|https://..." — hanya http(s).
export function parseLinks(raw: unknown): EventLink[] {
  return String(raw ?? "").split(/\s*;\s*|\n/).map((part) => {
    const i = part.indexOf("|");
    const url = (i >= 0 ? part.slice(i + 1) : part).trim();
    const label = (i >= 0 ? part.slice(0, i) : "").trim() || "Link";
    return { label, url };
  }).filter((l) => /^https?:\/\/\S+$/i.test(l.url));
}
export const serializeLinks = (links: EventLink[]) =>
  links.map((l) => `${l.label.replace(/[|;\n]/g, " ").trim() || "Link"}|${l.url.trim().replace(/;/g, "%3B").replace(/\|/g, "%7C")}`).join(" ; ");

export const storeKey = (s: string) => String(s || "").trim().toLowerCase().replace(/^torch\s+/, "");
export function parseStores(raw: unknown): string[] {
  const list = [...new Set(String(raw ?? "").split(",").map(storeKey).filter(Boolean))];
  return !list.length || list.includes("all") ? ["all"] : list;
}
// Akun toko/merchant hanya melihat jadwal tokonya dan jadwal "semua toko".
export const visibleToStore = (stores: string[], names: string[]) =>
  stores.includes("all") || names.map(storeKey).some((n) => n && stores.includes(n));

export function rowToEvent(r: Record<string, unknown>): CalendarEvent | null {
  const s = (k: string) => String(r[k] ?? "").trim();
  const start = normalizeDate(r.start_date);
  if (!s("id") || !start || s("deleted_at")) return null;
  const end = normalizeDate(r.end_date);
  const type = s("type").toLowerCase().replace(/\s+/g, "_");
  const status = s("status").toLowerCase();
  return {
    id: s("id"), title: s("title") || "(tanpa judul)", type: typeMeta(type).key,
    start_date: start, end_date: end && end >= start ? end : start,
    start_time: normalizeTime(r.start_time), end_time: normalizeTime(r.end_time),
    stores: parseStores(r.store), location: s("location"), pic: s("pic"), description: s("description"),
    links: parseLinks(r.links), status: EVENT_STATUSES.some((x) => x.key === status) ? status : "terjadwal",
    proposal_date: normalizeDate(r.proposal_date), organizer: s("organizer"), price: s("price"), benefit: matchOption(BENEFITS, r.benefit),
    sender_name: s("sender_name"), sender_phone: normalizePhone(r.sender_phone), proposal_status: matchOption(PROPOSAL_STATUSES, r.proposal_status),
    created_by: s("created_by"), created_at: s("created_at"), update_by: s("update_by"), update_at: s("update_at"),
  };
}

export interface EventInput {
  title: string; type: string; start_date: string; end_date: string; start_time: string; end_time: string;
  stores: string[]; location: string; pic: string; description: string; links: EventLink[]; status: string;
  proposal_date?: string; organizer?: string; price?: string; benefit?: string; sender_name?: string; sender_phone?: string; proposal_status?: string;
}
type Fields = Pick<CalendarRow, "title" | "type" | "start_date" | "end_date" | "start_time" | "end_time" | "store" | "location" | "pic" | "description" | "links" | "status"
  | "proposal_date" | "organizer" | "price" | "benefit" | "sender_name" | "sender_phone" | "proposal_status">;

export function normalizeEventInput(b: Partial<EventInput> | null): { ok: true; v: Fields } | { ok: false; error: string } {
  const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const fail = (error: string) => ({ ok: false as const, error });
  const title = text(b?.title, 150);
  if (!title) return fail("Judul wajib diisi");
  if (!EVENT_TYPES.some((t) => t.key === b?.type)) return fail("Jenis jadwal tidak valid");
  const start = normalizeDate(b?.start_date);
  if (!start) return fail("Tanggal mulai tidak valid");
  const end = b?.end_date ? normalizeDate(b.end_date) : start;
  if (!end || end < start) return fail("Tanggal selesai tidak boleh sebelum tanggal mulai");
  const start_time = normalizeTime(b?.start_time);
  const end_time = normalizeTime(b?.end_time);
  if (start === end && start_time && end_time && end_time < start_time) return fail("Jam selesai tidak boleh sebelum jam mulai");
  const stores = Array.isArray(b?.stores) ? b.stores : [];
  if (!stores.length) return fail("Pilih toko atau Semua toko");
  const links = (Array.isArray(b?.links) ? b.links : []).slice(0, 10).map((l) => ({ label: text(l?.label, 60), url: text(l?.url, 500) })).filter((l) => l.url);
  if (links.some((l) => !/^https?:\/\/\S+$/i.test(l.url))) return fail("Link harus diawali http:// atau https:// tanpa spasi");
  const proposal_date = b?.proposal_date ? normalizeDate(b.proposal_date) : "";
  if (b?.proposal_date && !proposal_date) return fail("Tanggal masuk proposal tidak valid");
  return {
    ok: true,
    v: {
      title, type: b!.type!, start_date: start, end_date: end, start_time, end_time, store: parseStores(stores.join(",")).join(", "),
      location: text(b?.location, 150), pic: text(b?.pic, 100), description: text(b?.description, 2000), links: serializeLinks(links),
      status: EVENT_STATUSES.some((x) => x.key === b?.status) ? b!.status! : "terjadwal",
      proposal_date, organizer: text(b?.organizer, 150), price: text(b?.price, 150), benefit: matchOption(BENEFITS, b?.benefit),
      sender_name: text(b?.sender_name, 100), sender_phone: normalizePhone(text(b?.sender_phone, 30)), proposal_status: matchOption(PROPOSAL_STATUSES, b?.proposal_status),
    },
  };
}
export const toRowValues = (r: Partial<Record<string, unknown>>) => CALENDAR_COLUMNS.map((k) => String(r[k] ?? ""));

// ── Bulan & tanggal (string YYYY-MM / YYYY-MM-DD, dihitung di UTC agar bebas zona waktu) ──
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
}
export function monthRange(from: string, to: string): string[] {
  const out = [from];
  while (out[out.length - 1] < to && out.length < MAX_MONTHS) out.push(addMonths(out[out.length - 1], 1));
  return out;
}
// Sel kalender satu bulan, minggu mulai Senin; null = kotak kosong sebelum tanggal 1.
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`)];
}
export const onDate = (e: Pick<CalendarEvent, "start_date" | "end_date">, date: string) => e.start_date <= date && date <= e.end_date;
export const inMonths = (e: Pick<CalendarEvent, "start_date" | "end_date">, from: string, to: string) => e.start_date.slice(0, 7) <= to && e.end_date.slice(0, 7) >= from;

export type Phase = "not_join" | "batal" | "selesai" | "berlangsung" | "lewat" | "akan_datang";
export function phaseOf(e: { start_date: string; end_date: string; status: string; proposal_status?: string }, today: string): Phase {
  if (e.proposal_status === "not_join") return "not_join";
  if (e.status === "batal" || e.status === "selesai") return e.status;
  if (e.end_date < today) return "lewat";
  return e.start_date > today ? "akan_datang" : "berlangsung";
}
export const PHASE_LABEL: Record<Phase, string> = { not_join: "Not Join", batal: "Batal", selesai: "Selesai", berlangsung: "Berlangsung", lewat: "Sudah lewat", akan_datang: "Terjadwal" };
