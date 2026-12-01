// setInterval yang berhenti saat tab tidak terlihat (hemat invocation/CPU Vercel)
// dan menyegarkan begitu tab kembali aktif — kecuali baru dimuat kurang dari semenit lalu (pindah-pindah tab).
const VISIBLE_MIN_GAP_MS = 60_000;

export function visiblePoll(fn: () => void, ms: number): () => void {
  let last = Date.now(); // pemanggil sudah memuat data sekali saat mount
  const run = () => { last = Date.now(); fn(); };
  const tick = () => {
    if (typeof document !== "undefined" && document.hidden) return;
    run();
  };
  const id = setInterval(tick, ms);
  const onVisible = () => { if (!document.hidden && Date.now() - last >= VISIBLE_MIN_GAP_MS) run(); };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
