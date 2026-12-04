"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { PAGES_CHANNEL, pagesClientId, viewersOn, type Viewer } from "@/lib/pagePresence";

// Deretan foto/inisial user lain yang sedang membuka halaman yang sama (seperti spreadsheet).
// Lewat Ably presence: browser terhubung langsung ke Ably, Vercel hanya dipanggil untuk token (± sekali per jam).
// Hemat pesan Ably: pindah halaman baru dikabarkan setelah 3 detik; tab tersembunyi > 3 menit diputus.
const MOVE_DELAY = 3_000;
const IDLE_CLOSE = 3 * 60_000;
const COLORS = ["#0e7490", "#7c3aed", "#c2410c", "#15803d", "#be185d", "#1d4ed8"];
const colorOf = (id: string) => COLORS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];

function Avatar({ v }: { v: Viewer }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="flex h-7 w-7 flex-none items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold text-white ring-2 ring-[#ffffff] dark:ring-gray-800" style={{ background: colorOf(v.id) }}>
      {v.photo && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/drive-image?url=${encodeURIComponent(v.photo)}&sz=w128`} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      ) : v.name.charAt(0).toUpperCase()}
    </span>
  );
}

export default function PagePresence({ user }: { user: { user_name?: string; name?: string; photo_url?: string } | null }) {
  const pathname = usePathname();
  const [members, setMembers] = useState<{ clientId?: string; data?: unknown }[]>([]);
  const [open, setOpen] = useState(false);
  const userName = user?.user_name || "";
  const meRef = useRef({ name: "", photo: "", page: pathname });
  meRef.current = { name: user?.name || userName, photo: user?.photo_url || "", page: pathname };
  const sendRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!userName) return;
    let cancelled = false;
    let client: any = null;
    let idle: ReturnType<typeof setTimeout> | null = null;
    let sleeping = false;
    let onVis: (() => void) | null = null;
    (async () => {
      try {
        const Ably = await import("ably");
        if (cancelled) return;
        let denied = false;
        client = new Ably.Realtime({
          authCallback: async (_p: unknown, cb: (e: any, t: any) => void) => {
            try {
              const r = await fetch("/api/realtime/token?scope=pages", { cache: "no-store" });
              if (!r.ok) {
                if (r.status === 503 || r.status === 401) denied = true; // belum dikonfigurasi / sesi habis: jangan loop
                throw new Error(String(r.status));
              }
              cb(null, await r.json());
            } catch (e) {
              cb(e as Error, null);
              if (denied) client?.close();
            }
          },
        });
        const channel = client.channels.get(PAGES_CHANNEL);
        const refresh = async () => {
          try {
            const list = await channel.presence.get();
            if (!cancelled) setMembers(list);
          } catch {}
        };
        const enter = async () => {
          try {
            await channel.presence.enter({ ...meRef.current });
            await refresh();
          } catch {}
        };
        sendRef.current = () => { if (!sleeping) channel.presence.update({ ...meRef.current }).catch(() => {}); };
        onVis = () => {
          if (idle) clearTimeout(idle);
          if (document.visibilityState === "hidden") {
            idle = setTimeout(() => { sleeping = true; setMembers([]); client.close(); }, IDLE_CLOSE);
          } else if (sleeping) {
            sleeping = false;
            client.connect();
            enter();
          }
        };
        document.addEventListener("visibilitychange", onVis);
        channel.presence.subscribe(refresh);
        await enter();
      } catch {
        // tanpa realtime pun aplikasi tetap jalan normal
      }
    })();
    return () => {
      cancelled = true;
      if (idle) clearTimeout(idle);
      if (onVis) document.removeEventListener("visibilitychange", onVis);
      sendRef.current = null;
      try { client?.close(); } catch {}
    };
  }, [userName]);

  useEffect(() => {
    setOpen(false);
    const t = setTimeout(() => sendRef.current?.(), MOVE_DELAY);
    return () => clearTimeout(t);
  }, [pathname, user?.name, user?.photo_url]);

  const viewers = viewersOn(members, pathname, pagesClientId(userName));
  if (!viewers.length) return null;
  const names = viewers.map((v) => v.name).join(", ");
  return (
    <div className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} title={`Sedang membuka halaman ini: ${names}`} aria-label={`${viewers.length} orang lain sedang membuka halaman ini`} aria-expanded={open}
        className="flex h-10 items-center rounded-full bg-black/[0.06] px-1.5 ring-1 ring-black/5 dark:bg-white/10 dark:ring-white/10">
        <span className="flex -space-x-2">
          {viewers.slice(0, 3).map((v, i) => <span key={v.id} className={i === 2 ? "hidden sm:block" : ""}><Avatar v={v} /></span>)}
        </span>
        {viewers.length > 2 && <span className="ml-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300 sm:hidden">+{viewers.length - 2}</span>}
        {viewers.length > 3 && <span className="ml-1 hidden text-[11px] font-semibold text-gray-600 dark:text-gray-300 sm:inline">+{viewers.length - 3}</span>}
      </button>
      {/* Daftar ditaruh di body: backdrop-filter TopBar membuat elemen fixed/absolute terpotong di sana. */}
      {open && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div className="fixed right-3 top-[104px] z-[61] max-h-72 w-60 md:top-14 overflow-y-auto rounded-xl border border-gray-200 bg-[#ffffff] p-2 shadow-xl">
            <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Sedang membuka halaman ini</p>
            {viewers.map((v) => (
              <div key={v.id} className="flex items-center gap-2 px-2 py-1.5"><Avatar v={v} /><span className="min-w-0 truncate text-xs text-gray-800">{v.name}</span></div>
            ))}
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
