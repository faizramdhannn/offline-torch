"use client";

import { useEffect, useRef, useState } from "react";
import { Footprints, Gamepad2, RefreshCw, Rocket } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { HeroMascot } from "./HeroMascot";
import { ARENA_H, DinoGame } from "./DinoGame";
import { FlappyGame } from "./FlappyGame";

interface DashboardHeaderProps {
  dayLabel: string;
  dateLabel: string;
  userName?: string;
  pendingTotal?: number;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

function greeting(h: number): string {
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 19) return "Selamat sore";
  return "Selamat malam";
}

// Jam WIB hidup (dihitung di browser; tidak memanggil server).
const wib = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o }).format(d);

/** Banner "command center": jam WIB, sapaan personal, status sistem. Murni presentasi. */
export function DashboardHeader({ dayLabel, dateLabel, userName, pendingTotal, onRefresh, isRefreshing = false }: DashboardHeaderProps) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const hour = now ? Number(wib(now, { hour: "2-digit", hour12: false })) : 9;
  const first = (userName || "").trim().split(/\s+/)[0];

  // Game (Torch Run / Flappy Torch): closed → bursting (ledakan START!) → open (banner membesar, maskot turun, game dimulai)
  const reduced = !!useReducedMotion();
  const [phase, setPhase] = useState<"closed" | "bursting" | "open">("closed");
  const [settled, setSettled] = useState(false); // banner selesai membesar
  const [arrived, setArrived] = useState(false); // maskot sudah di "tanah"
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const [which, setWhich] = useState<"run" | "fly">("run");
  const [menu, setMenu] = useState(false); // pilihan game di atas tombol stik
  const padRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const off = (e: PointerEvent) => { if (!padRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("pointerdown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [menu]);
  const openGame = (pick: "run" | "fly") => {
    if (phase !== "closed") return;
    setWhich(pick); setMenu(false);
    if (reduced) { setPhase("open"); return; }
    setPhase("bursting");
    timer.current = setTimeout(() => setPhase("open"), 420);
  };
  const closeGame = () => { setPhase("closed"); setSettled(false); setArrived(false); };
  const gameOn = phase === "open";

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="cc-hero mb-5 px-5 py-6 sm:px-8 sm:py-7">
      <div className="cc-hero-sweep" />
      <HeroMascot game={gameOn} settled={settled} fly={which === "fly"} airY={ARENA_H} hidden={gameOn && arrived} onArrive={() => setArrived(true)} />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {greeting(hour)}{first ? `, ${first}` : ""}
          </h1>
          <p className="mt-1 text-sm text-white/60">{dayLabel}, {dateLabel}</p>
          {!!pendingTotal && (
            <div className="mt-4">
              <span className="cc-chip !border-amber-300/40 !text-amber-200">{pendingTotal} perlu tindakan</span>
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-4 sm:flex-col sm:items-end">
          <div className="text-left sm:text-right">
            <div className="cc-num text-4xl font-light leading-none tracking-tight text-white sm:text-5xl">
              {now ? wib(now, { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":") : "--:--"}
            </div>
            <div className="mt-1 text-[11px] uppercase tracking-[.16em] text-white/50">WIB</div>
          </div>
          <button
            onClick={onRefresh}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-sm font-medium text-white ring-1 ring-cyan-200/25 transition-colors hover:bg-white/20"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            <span className="hidden sm:inline">Sinkronkan</span>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false} onExitComplete={() => undefined}>
        {gameOn && (
          <motion.div
            key="arena"
            initial={{ height: 0 }}
            animate={{ height: ARENA_H }}
            exit={{ height: 0 }}
            transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 210, damping: 15, mass: 0.9 }}
            onAnimationComplete={(d) => { if ((d as { height?: number }).height === ARENA_H) setSettled(true); }}
            className="relative z-[3] -mx-5 -mb-6 mt-5 overflow-hidden sm:-mx-8 sm:-mb-7"
          >
            {!reduced && <motion.div aria-hidden className="pointer-events-none absolute inset-0 z-[6] bg-white" initial={{ opacity: 0.5 }} animate={{ opacity: 0 }} transition={{ duration: 0.45 }} />}
            {which === "fly"
              ? <FlappyGame ready={arrived} onExit={closeGame} reducedMotion={reduced} />
              : <DinoGame ready={arrived} onExit={closeGame} reducedMotion={reduced} />}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tombol stik di tengah-bawah banner: tombol arkade 3D + ledakan komik saat ditekan */}
      <AnimatePresence>
        {phase !== "open" && (
          <motion.div
            key="pad"
            ref={padRef}
            className="absolute bottom-3 left-1/2 z-[4] -translate-x-1/2"
            exit={{ scale: 0, rotate: 180, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <span aria-hidden className="cc-pad-ring pointer-events-none absolute inset-0 rounded-2xl bg-amber-300/50" />
            <motion.button
              onClick={() => { if (phase === "closed") setMenu((m) => !m); }}
              aria-label="Pilih game"
              aria-expanded={menu}
              title="Main game"
              whileHover={{ y: -3 }}
              whileTap={{ y: 4, scale: 0.9 }}
              className="cc-pad-wiggle group relative flex h-10 w-12 items-center justify-center rounded-2xl border-2 border-[#0b1220] bg-gradient-to-b from-amber-200 to-amber-400 text-[#0b1220] shadow-[0_4px_0_#92400e,0_8px_16px_-4px_rgba(0,0,0,.5)] active:shadow-[0_1px_0_#92400e]"
            >
              <Gamepad2 className="h-5 w-5" strokeWidth={2.4} />
              {!menu && <span className="pointer-events-none absolute -top-9 left-1/2 hidden -translate-x-1/2 -rotate-3 whitespace-nowrap rounded-xl border-2 border-[#0b1220] bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#0b1220] opacity-0 shadow-[2px_2px_0_#0b1220] transition group-hover:opacity-100 sm:block">Main yuk!</span>}
            </motion.button>
            <AnimatePresence>
              {menu && (
                <motion.div
                  key="menu" role="menu"
                  style={{ x: "-50%" }} /* dipusatkan lewat framer: transform Tailwind akan tertimpa animasi */
                  initial={{ opacity: 0, scale: 0.7, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8, y: 6 }}
                  transition={{ type: "spring", stiffness: 420, damping: 22 }}
                  className="absolute bottom-full left-1/2 mb-3 flex gap-2 rounded-2xl border-2 border-[#0b1220] bg-[#fffbeb] p-2 shadow-[3px_3px_0_#0b1220]"
                >
                  {([["run", "Torch Run", Footprints, "from-amber-200 to-amber-400"], ["fly", "Flappy Torch", Rocket, "from-rose-200 to-rose-400"]] as const).map(([id, label, Icon, tone]) => (
                    <button
                      key={id} role="menuitem" onClick={() => openGame(id)}
                      className={`flex h-12 min-w-[124px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 border-[#0b1220] bg-gradient-to-b ${tone} px-3 text-sm font-extrabold text-[#0b1220] shadow-[0_3px_0_#0b1220] transition active:translate-y-[2px] active:shadow-[0_1px_0_#0b1220]`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={2.6} /> {label}
                    </button>
                  ))}
                </motion.div>
              )}
              {phase === "bursting" && (
                <motion.svg
                  key="burst" viewBox="-70 -70 140 140" aria-hidden
                  className="pointer-events-none absolute -top-[88px] left-1/2 h-[140px] w-[140px] -translate-x-1/2"
                  initial={{ scale: 0, rotate: -40, opacity: 0 }}
                  animate={{ scale: [0, 1.4, 1.1], rotate: -8, opacity: 1 }}
                  exit={{ scale: 1.8, opacity: 0 }}
                  transition={{ duration: 0.38, ease: "easeOut" }}
                >
                  <polygon
                    points={Array.from({ length: 24 }, (_, i) => { const a = (Math.PI * 2 * i) / 24, r = i % 2 ? 40 : 66; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(" ")}
                    fill="#fde047" stroke="#0b1220" strokeWidth="5" strokeLinejoin="round"
                  />
                  <text x="0" y="8" textAnchor="middle" fontSize="25" fontWeight="900" fontStyle="italic" fill="#fb7185" stroke="#0b1220" strokeWidth="6" paintOrder="stroke" style={{ letterSpacing: ".02em" }}>START!</text>
                </motion.svg>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
