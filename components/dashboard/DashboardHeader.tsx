"use client";

import { useEffect, useRef, useState } from "react";
import { Gamepad2, RefreshCw } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { HeroMascot } from "./HeroMascot";
import { ARENA_H, DinoGame } from "./DinoGame";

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

  // Game "Torch Run": closed → bursting (ledakan START!) → open (banner membesar, maskot turun, game dimulai)
  const reduced = !!useReducedMotion();
  const [phase, setPhase] = useState<"closed" | "bursting" | "open">("closed");
  const [settled, setSettled] = useState(false); // banner selesai membesar
  const [arrived, setArrived] = useState(false); // maskot sudah di "tanah"
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const openGame = () => {
    if (phase !== "closed") return;
    if (reduced) { setPhase("open"); return; }
    setPhase("bursting");
    timer.current = setTimeout(() => setPhase("open"), 420);
  };
  const closeGame = () => { setPhase("closed"); setSettled(false); setArrived(false); };
  const gameOn = phase === "open";

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }} className="cc-hero mb-5 px-5 py-6 sm:px-8 sm:py-7">
      <div className="cc-hero-sweep" />
      <HeroMascot game={gameOn} settled={settled} hidden={gameOn && arrived} onArrive={() => setArrived(true)} />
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
            <DinoGame ready={arrived} onExit={closeGame} reducedMotion={reduced} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tombol stik di tengah-bawah banner: tombol arkade 3D + ledakan komik saat ditekan */}
      <AnimatePresence>
        {phase !== "open" && (
          <motion.div
            key="pad"
            className="absolute bottom-3 left-1/2 z-[4] -translate-x-1/2"
            exit={{ scale: 0, rotate: 180, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <span aria-hidden className="cc-pad-ring pointer-events-none absolute inset-0 rounded-2xl bg-amber-300/50" />
            <motion.button
              onClick={openGame}
              aria-label="Main game Torch Run"
              title="Main game"
              whileHover={{ y: -3 }}
              whileTap={{ y: 4, scale: 0.9 }}
              className="cc-pad-wiggle group relative flex h-10 w-12 items-center justify-center rounded-2xl border-2 border-[#0b1220] bg-gradient-to-b from-amber-200 to-amber-400 text-[#0b1220] shadow-[0_4px_0_#92400e,0_8px_16px_-4px_rgba(0,0,0,.5)] active:shadow-[0_1px_0_#92400e]"
            >
              <Gamepad2 className="h-5 w-5" strokeWidth={2.4} />
              <span className="pointer-events-none absolute -top-9 left-1/2 hidden -translate-x-1/2 -rotate-3 whitespace-nowrap rounded-xl border-2 border-[#0b1220] bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#0b1220] opacity-0 shadow-[2px_2px_0_#0b1220] transition group-hover:opacity-100 sm:block">Main yuk!</span>
            </motion.button>
            <AnimatePresence>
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
