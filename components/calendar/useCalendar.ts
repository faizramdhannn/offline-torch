"use client";

import { useCallback, useEffect, useState } from "react";
import type { CalendarEvent, EventInput } from "@/lib/calendar";

// Data & aksi kalender, dipakai halaman daftar dan halaman detail.
// Seluruh jadwal dimuat sekali; filter/detail dihitung di browser (hemat invocation).
export function useCalendar() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/calendar", { cache: "no-cache" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat kalender");
      setEvents(data.events || []);
      setCanManage(!!data.canManage);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Gagal memuat kalender");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (v: EventInput, id?: string) => {
    const res = await fetch("/api/calendar", { method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(id ? { ...v, id } : v) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Gagal menyimpan");
    await load();
  };
  const remove = async (id: string) => {
    const res = await fetch(`/api/calendar?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) throw new Error((await res.json()).error || "Gagal menghapus");
  };

  return { events, canManage, loading, loadError, setLoadError, load, save, remove };
}
