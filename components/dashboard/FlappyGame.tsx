"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2, VolumeX, X } from "lucide-react";
import { createPlayer, type Sfx } from "@/lib/dinoSound";
import { ARENA, COL_W, FLOOR, FX, newFlappy, stepFlappy, type Column, type FlappyState } from "@/lib/flappyGame";
import { burst, pad, readHi, readSnd, saveHi, saveSnd } from "./DinoGame";

/**
 * "Flappy Torch": maskot Torch terbang berjubah ala Superman melewati celah di antara tumpukan kardus.
 * Semua berjalan di browser (canvas) — tidak memanggil server. Logika di lib/flappyGame.ts.
 * Kontrol: Spasi / panah atas / klik / ketuk arena = kepak. Skor tertinggi disimpan di browser ini saja.
 */
export const FLY_H = ARENA;
const FS = 64;
const HI_KEY = "torch_fly_hi";
const RUN = [[3, 0], [3, 1]] as const;
type Status = "wait" | "ready" | "go" | "playing" | "over";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// Tumpukan kardus karton: badan bersegmen + tutup lebih lebar di tepi celah, garis tepi tebal ala komik.
function drawStack(c: CanvasRenderingContext2D, x: number, top: number, bottom: number, capAtBottom: boolean) {
  const h = bottom - top;
  if (h <= 0) return;
  c.lineJoin = "round"; c.lineWidth = 3; c.strokeStyle = "#0b1220";
  c.fillStyle = "#c98b4a"; c.fillRect(x, top, COL_W, h); c.strokeRect(x, top, COL_W, h);
  c.fillStyle = "rgba(253,230,138,.8)"; c.fillRect(x + COL_W / 2 - 4, top, 8, h); // lakban
  c.lineWidth = 2;
  for (let k = 1; ; k++) {
    const y = capAtBottom ? bottom - 14 - k * 30 : top + 14 + k * 30;
    if (y <= top + 2 || y >= bottom - 2) break;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + COL_W, y); c.stroke();
  }
  const capY = capAtBottom ? bottom - 14 : top;
  c.fillStyle = "#e0a35e"; c.lineWidth = 3; c.fillRect(x - 4, capY, COL_W + 8, 14); c.strokeRect(x - 4, capY, COL_W + 8, 14);
  c.fillStyle = "#fde68a"; c.fillRect(x + COL_W / 2 - 4, capY + 1, 8, 12);
}
function drawColumn(c: CanvasRenderingContext2D, col: Column) {
  drawStack(c, col.x, -4, col.gapY - col.gap / 2, true);
  drawStack(c, col.x, col.gapY + col.gap / 2, ARENA - FLOOR, false);
}

// Jubah merah ala Superman: pita bergelombang di belakang maskot (koordinat lokal, pusat sprite = 0,0).
// Ekornya terseret berlawanan arah gerak vertikal; makin cepat jatuh/naik, makin menekuk. Mati = terkulai.
function drawCape(c: CanvasRenderingContext2D, t: number, vy: number, over: boolean, speed: number) {
  const N = 8, ax = -9, ay = 3, ah = 15;
  const drag = over ? 16 : clamp(-vy * 0.05, -18, 18);
  const amp = over ? 0 : 3.2, seg = over ? 4.5 : 6.5 + speed / 90;
  const top: [number, number][] = [], bot: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const k = i / N, w = Math.sin(t * 18 - i * 0.9) * amp * k, d = drag * k * k + (over ? 10 * k : 0);
    top.push([ax - i * seg, ay + w + d]);
    bot.push([ax - 1 - i * seg * 0.96, ay + ah + w + d + i * 1.6]);
  }
  c.lineJoin = "round"; c.lineWidth = 3; c.strokeStyle = "#0b1220";
  c.beginPath();
  c.moveTo(top[0][0], top[0][1]);
  for (const p of top) c.lineTo(p[0], p[1]);
  for (let i = N; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]);
  c.closePath(); c.fillStyle = "#ef4444"; c.fill(); c.stroke();
  // lipatan kain + sisi terang
  c.lineWidth = 2; c.strokeStyle = "rgba(127,29,29,.6)";
  for (let i = 2; i < N; i += 2) { c.beginPath(); c.moveTo(top[i][0], top[i][1] + 2); c.lineTo(bot[i][0], bot[i][1] - 1); c.stroke(); }
  c.strokeStyle = "#fca5a5"; c.beginPath(); c.moveTo(top[0][0] - 1, top[0][1] + 2); for (const p of top) c.lineTo(p[0], p[1] + 2); c.stroke();
}

export function FlappyGame({ ready, onExit, reducedMotion }: { ready: boolean; onExit: () => void; reducedMotion: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [status, setStatusState] = useState<Status>("wait");
  const [result, setResult] = useState({ score: 0, record: false });
  const [hi, setHi] = useState(0);
  const st = useRef<Status>("wait");
  const hiRef = useRef(0);
  const g = useRef<FlappyState>(newFlappy());
  const flapReq = useRef(false);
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
    if (on) { audio.current?.unlock(); audio.current?.play("coin"); }
  };
  const setStatus = (s: Status) => { st.current = s; setStatusState(s); };
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  const begin = useCallback((quick: boolean) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    g.current = newFlappy(); flapReq.current = false;
    if (quick) { setStatus("go"); sfx("go"); later(() => setStatus("playing"), 450); return; }
    setStatus("ready"); sfx("ready");
    later(() => { setStatus("go"); sfx("go"); }, 850);
    later(() => setStatus("playing"), 1400);
  }, [sfx]);

  useEffect(() => { hiRef.current = readHi(HI_KEY); setHi(hiRef.current); }, []);
  useEffect(() => { if (ready) begin(false); return () => { timers.current.forEach(clearTimeout); timers.current = []; }; }, [ready, begin]);

  const press = useCallback(() => {
    if (st.current === "over") { if (performance.now() - overAt.current > 450) begin(true); return; }
    if (st.current === "playing") flapReq.current = true;
  }, [begin]);

  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.code !== "ArrowUp" && e.code !== "KeyW") return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      e.preventDefault();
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
    let W = 0, raf = 0, last = performance.now(), t = 0, flapAt = -9, milestone = 0;
    const puffs: { x: number; y: number; life: number }[] = [];
    const clouds = [0.1, 0.36, 0.62, 0.9].map((p, i) => ({ p, y: 20 + (i % 2) * 30, w: 46 + i * 8 }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wrap.clientWidth;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(ARENA * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(wrap);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt; // max(0): timestamp rAF bisa lebih awal dari performance.now()
      const s = g.current, fy = ARENA - FLOOR;

      if (st.current === "playing") {
        const ev = stepFlappy(s, dt, flapReq.current, W);
        flapReq.current = false;
        if (ev.flapped) { flapAt = t; puffs.push({ x: FX - 14, y: s.y + 14, life: 1 }); sfx("flap"); }
        if (ev.scored) {
          sfx("point");
          const ms = Math.floor(s.score / 10);
          if (ms > milestone) { milestone = ms; sfx("coin"); }
        }
        if (s.over) {
          const score = s.score, record = score > hiRef.current;
          if (record) { hiRef.current = score; saveHi(score, HI_KEY); setHi(score); }
          overAt.current = performance.now();
          sfx(record ? "record" : "over");
          setResult({ score, record });
          setStatus("over");
        }
      }

      ctx.clearRect(0, 0, W, ARENA);
      const moving = st.current === "playing" && s.started;
      const speed = moving ? s.speed : 0;

      ctx.fillStyle = "rgba(190,230,255,.13)";
      for (const c of clouds) {
        const x = ((c.p * (W + 120) - s.dist * 0.12 - t * 4) % (W + 120) + (W + 120)) % (W + 120) - 60;
        ctx.beginPath(); ctx.roundRect(x, c.y, c.w, 14, 7); ctx.fill();
        ctx.beginPath(); ctx.roundRect(x + 10, c.y - 8, c.w * 0.5, 14, 7); ctx.fill();
      }
      if (moving) { // garis kecepatan
        ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
          const y = 18 + i * 28 + (i % 2) * 7, x = W - (((t * speed * 1.6) + i * 173) % (W + 160)) + 40;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 46, y); ctx.stroke();
        }
      }

      for (const col of s.cols) drawColumn(ctx, col);

      // lantai
      ctx.fillStyle = "rgba(6,22,30,.7)"; ctx.fillRect(0, fy, W, FLOOR);
      ctx.strokeStyle = "#5eead4"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(W, fy); ctx.stroke();
      ctx.strokeStyle = "rgba(94,234,212,.5)"; ctx.lineWidth = 2;
      for (let x = -(s.dist % 46); x < W; x += 46) { ctx.beginPath(); ctx.moveTo(x, fy + 9); ctx.lineTo(x + 14, fy + 9); ctx.stroke(); }

      for (let i = puffs.length - 1; i >= 0; i--) { // bintang/debu kepakan
        const p = puffs[i]; p.life -= dt * 2.8;
        if (p.life <= 0) { puffs.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(255,255,255,${p.life * 0.75})`;
        ctx.beginPath(); ctx.arc(p.x - (1 - p.life) * 16, p.y + (1 - p.life) * 10, 2 + (1 - p.life) * 6, 0, Math.PI * 2); ctx.fill();
      }

      // pemain: sprite + jubah, miring sesuai kecepatan vertikal
      const bob = s.started || st.current === "over" ? 0 : Math.sin(t * 4) * 4;
      const py = s.y + bob;
      const flapping = t - flapAt < 0.28;
      const f = s.over ? [3, 2] : RUN[Math.floor(t * (flapping ? 16 : 7)) % RUN.length];
      const tilt = s.over ? 0.5 : clamp(s.vy / 1100, -0.32, 0.45);
      ctx.save();
      ctx.translate(FX, py); ctx.rotate(tilt);
      if (!reducedMotion || s.over) drawCape(ctx, t, s.over ? 0 : s.vy, s.over, speed);
      else drawCape(ctx, 0, 0, false, speed);
      if (img.complete && img.naturalWidth) ctx.drawImage(img, f[0] * FS, f[1] * FS, FS, FS, -FS / 2, -FS / 2, FS, FS);
      ctx.fillStyle = "#fde047"; ctx.lineWidth = 2; ctx.strokeStyle = "#0b1220"; // kancing jubah di leher
      ctx.beginPath(); ctx.arc(-8, 2, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (s.over) burst(ctx, FX + 22, py - 14, 20 + Math.sin(t * 30) * 2, "#fde047");

      if (st.current === "playing" && !s.started) { // petunjuk sebelum kepakan pertama
        ctx.font = "italic 900 20px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.lineJoin = "round";
        ctx.lineWidth = 5; ctx.strokeStyle = "#0b1220"; ctx.strokeText("Ketuk / Spasi!", FX + 44, py + 6);
        ctx.fillStyle = "#fde047"; ctx.fillText("Ketuk / Spasi!", FX + 44, py + 6);
      }

      ctx.font = "800 15px ui-monospace, SFMono-Regular, Menlo, monospace"; ctx.textAlign = "right";
      const sx = W - 102;
      ctx.fillStyle = "rgba(190,230,255,.65)"; ctx.fillText(`HI ${pad(hiRef.current)}`, sx - 92, 28);
      ctx.fillStyle = "#fff"; ctx.fillText(pad(s.score), sx, 28);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [ready, sfx, reducedMotion]);

  return (
    <div
      ref={box}
      onPointerDown={press}
      className="cc-arena relative w-full cursor-pointer select-none touch-manipulation"
      style={{ height: ARENA }}
      role="application"
      aria-label="Flappy Torch: tekan Spasi atau ketuk untuk terbang"
    >
      <canvas ref={cv} className="absolute inset-0 h-full w-full" style={{ width: "100%", height: ARENA }} />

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
            <motion.div key="go" initial={{ scale: 0.2, rotate: 12, opacity: 0 }} animate={{ scale: [0.2, 1.4, 1], rotate: 3, opacity: 1 }} exit={{ scale: 2.2, opacity: 0 }} transition={{ duration: 0.4 }} className="cc-comic cc-comic-red text-4xl sm:text-7xl">
              Terbang!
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
