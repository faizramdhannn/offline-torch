// Efek suara 8-bit "Torch Run" — disintesis langsung di browser (Web Audio), tanpa file audio.
// Definisi nada dipisah dari pemutar supaya bisa dites tanpa AudioContext.
export type Sfx = "jump" | "land" | "coin" | "ready" | "go" | "over" | "record" | "flap" | "point";
export interface Beep { f0: number; f1: number; dur: number; at?: number; type?: OscillatorType; vol?: number }

export const SFX: Record<Sfx, Beep[]> = {
  jump: [{ f0: 330, f1: 780, dur: 0.14, type: "square", vol: 0.07 }],
  flap: [{ f0: 280, f1: 540, dur: 0.1, type: "triangle", vol: 0.09 }],
  point: [{ f0: 1175, f1: 1175, dur: 0.08, type: "square", vol: 0.05 }],
  land: [{ f0: 150, f1: 70, dur: 0.07, type: "triangle", vol: 0.1 }],
  coin: [{ f0: 988, f1: 988, dur: 0.07, type: "square", vol: 0.06 }, { f0: 1319, f1: 1319, dur: 0.22, at: 0.07, type: "square", vol: 0.06 }],
  ready: [{ f0: 523, f1: 523, dur: 0.16, type: "square", vol: 0.06 }],
  go: [{ f0: 784, f1: 784, dur: 0.12, type: "square", vol: 0.07 }, { f0: 1047, f1: 1047, dur: 0.3, at: 0.1, type: "square", vol: 0.07 }],
  over: [{ f0: 392, f1: 330, dur: 0.15, type: "square", vol: 0.07 }, { f0: 311, f1: 247, dur: 0.18, at: 0.15, type: "square", vol: 0.07 }, { f0: 196, f1: 110, dur: 0.4, at: 0.33, type: "sawtooth", vol: 0.06 }],
  record: [523, 659, 784, 1047].map((f, i) => ({ f0: f, f1: f, dur: 0.13, at: i * 0.11, type: "square" as const, vol: 0.06 })).concat([{ f0: 1047, f1: 1047, dur: 0.35, at: 0.5, type: "square", vol: 0.06 }]),
};

export function createPlayer() {
  let ctx: AudioContext | null = null;
  const get = () => {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  };
  return {
    /** Panggil dari event klik saat suara dinyalakan (aturan autoplay browser). */
    unlock: () => { get(); },
    play(name: Sfx) {
      const c = get();
      if (!c) return;
      for (const b of SFX[name]) {
        const t = c.currentTime + (b.at ?? 0);
        const o = c.createOscillator(), g = c.createGain();
        o.type = b.type ?? "square";
        o.frequency.setValueAtTime(b.f0, t);
        if (b.f1 !== b.f0) o.frequency.exponentialRampToValueAtTime(b.f1, t + b.dur);
        g.gain.setValueAtTime(b.vol ?? 0.06, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + b.dur);
        o.connect(g).connect(c.destination);
        o.start(t); o.stop(t + b.dur + 0.02);
      }
    },
    close: () => { void ctx?.close(); ctx = null; },
  };
}
