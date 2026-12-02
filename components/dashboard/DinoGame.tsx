"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2, VolumeX, X } from "lucide-react";
import { createPlayer, type Sfx } from "@/lib/dinoSound";
import { GROUND, PLAYER_X, newGame, scoreOf, step, type GameState, type Obstacle } from "@/lib/dinoGame";

/**
 * "Torch Run": game lari ala dino Chrome di dalam banner Dashboard. Maskot melompati tas & koper.
 * Semua berjalan di browser (canvas) — tidak memanggil server. Logika di lib/dinoGame.ts.
 * Kontrol: Spasi / panah atas / klik / ketuk arena. Skor tertinggi disimpan di browser ini saja.
 */
export const ARENA_H = 176;
const FS = 64, FOOT = 5;
export const HI_KEY = "torch_run_hi";
export const SND_KEY = "torch_run_snd"; // "1" = suara menyala (bawaan: mati)
const FRAMES = { run: [[3, 0], [3, 1]], idle: [[3, 3]], hurt: [[3, 2]], jump: [[3, 1]] } as const;
type Status = "wait" | "ready" | "go" | "playing" | "over";

export const readHi = (key = HI_KEY) => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
export const saveHi = (n: number, key = HI_KEY) => { try { localStorage.setItem(key, String(n)); } catch { /* mode privat: abaikan */ } };
export const readSnd = () => { try { return localStorage.getItem(SND_KEY) === "1"; } catch { return false; } };
export const saveSnd = (on: boolean) => { try { localStorage.setItem(SND_KEY, on ? "1" : "0"); } catch { /* abaikan */ } };
export const pad = (n: number) => String(n).padStart(5, "0");

export function burst(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16, rr = i % 2 ? r * 0.55 : r;
    c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = "#0b1220"; c.stroke();
}

// Rintangan bertema Torch: ransel (oranye) dan koper (teal), garis tepi tebal ala komik.
function drawOb(c: CanvasRenderingContext2D, o: Obstacle, gy: number) {
  const one = (x: number, w: number, h: number, kind: "bag" | "case") => {
    c.lineWidth = 3; c.strokeStyle = "#0b1220"; c.lineJoin = "round";
    const top = gy - h;
    if (kind === "bag") {
      c.fillStyle = "#f59e0b"; c.beginPath(); c.roundRect(x, top, w, h, 8); c.fill(); c.stroke();
      c.fillStyle = "#fcd34d"; c.beginPath(); c.roundRect(x + 5, top + h * 0.5, w - 10, h * 0.38, 4); c.fill(); c.lineWidth = 2; c.stroke();
      c.lineWidth = 3; c.beginPath(); c.arc(x + w / 2, top - 1, 6, Math.PI, 0); c.stroke(); // pegangan
    } else {
      c.fillStyle = "#14b8a6"; c.beginPath(); c.roundRect(x, top, w, h, 5); c.fill(); c.stroke();
      c.fillStyle = "#5eead4"; c.fillRect(x + 6, top + 4, 4, h - 8);
      c.fillStyle = "#99f6e4"; c.fillRect(x + w - 10, top + 4, 4, h - 8);
      c.lineWidth = 3; c.beginPath(); c.moveTo(x + w / 2 - 6, top); c.lineTo(x + w / 2 - 6, top - 7); c.lineTo(x + w / 2 + 6, top - 7); c.lineTo(x + w / 2 + 6, top); c.stroke(); // gagang
    }
  };
  if (o.kind === "pair") { one(o.x, 28, 36, "bag"); one(o.x + 46, 32, 40, "case"); }
  else one(o.x, o.w, o.h, o.kind === "bag" ? "bag" : "case");
}

export function DinoGame({ ready, onExit, reducedMotion }: { ready: boolean; onExit: () => void; reducedMotion: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [status, setStatusState] = useState<Status>("wait");
  const [result, setResult] = useState({ score: 0, record: false });
  const [hi, setHi] = useState(0);
  const st = useRef<Status>("wait");
  const hiRef = useRef(0);
  const g = useRef<GameState>(newGame());
  const jumpReq = useRef(false);
  const overAt = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(false);
  const audio = useRef<ReturnType<typeof createPlayer> | null>(null);
  const sfx = useCallback((n: Sfx) => { if (soundRef.current) audio.current?.play(n); }, []);
  useEffect(() => {
    audio.current = createPlayer();
    soundRef.current = readSnd(); setSound(soundRef.current);
    return () => { audio.current?.close(); audio.current = null; };
  }, []);
  const toggleSound = () => {
    const on = !soundRef.current;
    soundRef.current = on; setSound(on); saveSnd(on);
    if (on) { audio.current?.unlock(); audio.current?.play("coin"); } // klik ini = izin suara dari browser
  };
  const setStatus = (s: Status) => { st.current = s; setStatusState(s); };
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  const begin = useCallback((quick: boolean) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    g.current = newGame(); jumpReq.current = false;
    if (quick) { setStatus("go"); sfx("go"); later(() => setStatus("playing"), 450); return; }
    setStatus("ready"); sfx("ready");
    later(() => { setStatus("go"); sfx("go"); }, 850);
    later(() => setStatus("playing"), 1400);
  }, [sfx]);

  useEffect(() => { hiRef.current = readHi(); setHi(hiRef.current); }, []);
  useEffect(() => { if (ready) begin(false); return () => { timers.current.forEach(clearTimeout); timers.current = []; }; }, [ready, begin]);

  const press = useCallback(() => {
    if (st.current === "over") { if (performance.now() - overAt.current > 450) begin(true); return; }
    if (st.current === "playing") jumpReq.current = true;
  }, [begin]);

  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.code !== "ArrowUp" && e.code !== "KeyW") return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      e.preventDefault(); // Spasi jangan menggulung halaman saat game terbuka
      if (!e.repeat) press();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, press]);

  useEffect(() => {
    if (!ready) return;
    const canvas = cv.current, wrap = box.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image(); img.src = "/maskot/torch.png";
    let W = 0, raf = 0, last = performance.now(), t = 0, wasAir = false, milestone = 0;
    const puffs: { x: number; y: number; life: number }[] = [];
    const clouds = [0.12, 0.38, 0.63, 0.88].map((p, i) => ({ p, y: 26 + (i % 2) * 22, w: 46 + i * 8 }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wrap.clientWidth;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(ARENA_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(wrap);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt; // max(0): timestamp rAF bisa lebih awal dari performance.now()
      const s = g.current, gy = ARENA_H - GROUND;

      if (st.current === "playing") {
        const jumped = step(s, dt, jumpReq.current, W);
        jumpReq.current = false;
        if (jumped) { puffs.push({ x: PLAYER_X - 8, y: gy, life: 1 }); sfx("jump"); }
        if (wasAir && s.y === 0) { puffs.push({ x: PLAYER_X, y: gy, life: 1 }); sfx("land"); }
        wasAir = s.y > 0;
        const ms = Math.floor(scoreOf(s) / 100);
        if (ms > milestone) { milestone = ms; if (!s.over) sfx("coin"); }
        if (s.over) {
          const score = scoreOf(s), record = score > hiRef.current;
          if (record) { hiRef.current = score; saveHi(score); setHi(score); }
          overAt.current = performance.now();
          sfx(record ? "record" : "over");
          setResult({ score, record });
          setStatus("over");
        }
      }

      ctx.clearRect(0, 0, W, ARENA_H);
      const dist = s.dist, speed = st.current === "playing" ? s.speed : 0;

      // awan melayang pelan (paralaks)
      ctx.fillStyle = "rgba(190,230,255,.13)";
      for (const c of clouds) {
        const x = ((c.p * (W + 120) - dist * 0.12 - t * 4) % (W + 120) + (W + 120)) % (W + 120) - 60;
        ctx.beginPath(); ctx.roundRect(x, c.y, c.w, 14, 7); ctx.fill();
        ctx.beginPath(); ctx.roundRect(x + 10, c.y - 8, c.w * 0.5, 14, 7); ctx.fill();
      }
      // garis kecepatan saat ngebut
      if (speed > 420) {
        ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
          const y = 22 + i * 24 + (i % 2) * 6, x = W - (((t * speed * 1.3) + i * 173) % (W + 160)) + 40;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 46, y); ctx.stroke();
        }
      }
      // tanah: garis tebal + tanda yang bergeser
      ctx.fillStyle = "rgba(6,22,30,.55)"; ctx.fillRect(0, gy, W, GROUND);
      ctx.strokeStyle = "#5eead4"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      ctx.strokeStyle = "rgba(94,234,212,.5)"; ctx.lineWidth = 2;
      for (let x = -(dist % 46); x < W; x += 46) { ctx.beginPath(); ctx.moveTo(x, gy + 9); ctx.lineTo(x + 14, gy + 9); ctx.stroke(); }
      for (let x = -((dist * 1.3) % 94) + 30; x < W; x += 94) { ctx.beginPath(); ctx.moveTo(x, gy + 18); ctx.lineTo(x + 6, gy + 18); ctx.stroke(); }

      for (const o of s.obstacles) drawOb(ctx, o, gy);

      // debu saat lompat/mendarat
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.life -= dt * 2.6;
        if (p.life <= 0) { puffs.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(255,255,255,${p.life * 0.7})`;
        ctx.beginPath(); ctx.arc(p.x - (1 - p.life) * 14, p.y - 4 - (1 - p.life) * 6, 3 + (1 - p.life) * 7, 0, Math.PI * 2); ctx.fill();
      }

      // pemain (sprite maskot)
      const set = s.over ? FRAMES.hurt : s.y > 0 ? FRAMES.jump : st.current === "playing" ? FRAMES.run : FRAMES.idle;
      const f = set[Math.floor(t * (speed > 500 ? 14 : 10)) % set.length];
      const px = PLAYER_X - FS / 2, py = gy - FS + FOOT - s.y;
      if (img.complete && img.naturalWidth) ctx.drawImage(img, f[0] * FS, f[1] * FS, FS, FS, px, py, FS, FS);
      if (s.over) burst(ctx, PLAYER_X + 24, gy - 44, 20 + Math.sin(t * 30) * 2, "#fde047");

      // skor
      ctx.font = "800 15px ui-monospace, SFMono-Regular, Menlo, monospace"; ctx.textAlign = "right";
      const sx = W - 102;
      ctx.fillStyle = "rgba(190,230,255,.65)"; ctx.fillText(`HI ${pad(hiRef.current)}`, sx - 92, 28);
      ctx.fillStyle = "#fff"; ctx.fillText(pad(scoreOf(s)), sx, 28);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [ready, sfx]);

  return (
    <div
      ref={box}
      onPointerDown={press}
      className="cc-arena relative w-full cursor-pointer select-none touch-manipulation"
      style={{ height: ARENA_H }}
      role="application"
      aria-label="Torch Run: tekan Spasi atau ketuk untuk melompat"
    >
      <canvas ref={cv} className="absolute inset-0 h-full w-full" style={{ width: "100%", height: ARENA_H }} />

      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={toggleSound}
        aria-label={sound ? "Matikan suara" : "Nyalakan suara"}
        aria-pressed={sound}
        title={sound ? "Suara menyala" : "Suara mati"}
        className="absolute right-14 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-cyan-200/30 transition hover:bg-white/25"
      >
        {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-70" />}
      </button>

      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onExit}
        aria-label="Tutup game"
        className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-cyan-200/30 transition hover:bg-white/25"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center">
        <AnimatePresence mode="wait">
          {status === "ready" && (
            <motion.div key="ready" initial={{ scale: 0, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -4, opacity: 1 }} exit={{ scale: 1.5, opacity: 0 }} transition={{ type: "spring", stiffness: reducedMotion ? 500 : 420, damping: 14 }} className="cc-comic text-5xl sm:text-6xl">
              Siap?
            </motion.div>
          )}
          {status === "go" && (
            <motion.div key="go" initial={{ scale: 0.2, rotate: 12, opacity: 0 }} animate={{ scale: [0.2, 1.4, 1], rotate: 3, opacity: 1 }} exit={{ scale: 2.2, opacity: 0 }} transition={{ duration: 0.4 }} className="cc-comic cc-comic-red text-6xl sm:text-7xl">
              Go!
            </motion.div>
          )}
          {status === "over" && (
            <motion.div key="over" initial={{ scale: 0, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 13 }} className="flex flex-col items-center gap-2 text-center">
              <span className={`cc-comic cc-comic-red text-4xl sm:text-5xl ${reducedMotion ? "" : "cc-shake"}`}>Game Over</span>
              <span className="rounded-full bg-[#fde047] px-3 py-1 text-xs font-extrabold text-[#0b1220] ring-2 ring-[#0b1220]">
                {result.record ? `Rekor baru! ${result.score}` : `Skor ${result.score} · Rekor ${hi}`}
              </span>
              <span className="text-[11px] font-semibold text-white/80">Spasi / ketuk untuk main lagi</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
