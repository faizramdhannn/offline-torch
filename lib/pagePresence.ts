// "Siapa sedang membuka menu ini" (logika murni, dipakai components/PagePresence.tsx dan tes).
export const PAGES_CHANNEL = "pages";
export const pagesClientId = (userName: string) => `user:${userName}`;
export interface Viewer { id: string; name: string; photo: string }

// Orang lain di halaman yang sama; satu akun dengan beberapa tab/perangkat tampil sekali.
export function viewersOn(members: { clientId?: string; data?: any }[], page: string, selfId: string): Viewer[] {
  const out = new Map<string, Viewer>();
  for (const m of members) {
    const id = m.clientId || "";
    let d = m.data;
    if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
    if (!id || id === selfId || d?.page !== page) continue;
    out.set(id, { id, name: String(d.name || id.replace(/^user:/, "")), photo: String(d.photo || out.get(id)?.photo || "") });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
