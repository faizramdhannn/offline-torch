// Logika murni game "Flappy Torch" di banner Dashboard (tanpa DOM/canvas, supaya bisa dites).
// Satuan: piksel dan detik. y = posisi tengah pemain dari ATAS arena (ke bawah = positif).
export const ARENA = 176; // tinggi arena (sama dengan ARENA_H di DinoGame)
export const FLOOR = 16; // tebal lantai di dasar arena (menyentuhnya = kalah)
export const FX = 72; // posisi x pemain (sama dengan PLAYER_X Torch Run)
export const F_GRAVITY = 1500;
export const FLAP_V = 430; // kecepatan naik tiap kepakan (puncak ≈ v²/2g ≈ 62 px)
export const MAX_FALL = 620;
export const F_HIT_W = 22; // kotak tabrak (lebih kecil dari gambar & jubah supaya adil)
export const F_HIT_H = 30;
export const COL_W = 46; // lebar tumpukan kardus
export const START_GAP = 100;
export const MIN_GAP = 76;
export const SPACING = 230; // jarak horizontal antar tumpukan
export const MAX_SHIFT = 62; // selisih tinggi celah maksimum antar tumpukan (masih terjangkau)
export const F_MIN_SPEED = 170;
export const F_MAX_SPEED = 250;

export interface Column { x: number; gapY: number; gap: number; passed: boolean }
export interface FlappyState {
  y: number;
  vy: number; // positif = turun
  started: boolean; // belum kepak pertama = melayang menunggu
  speed: number;
  dist: number;
  score: number;
  cols: Column[];
  next: number; // sisa jarak sebelum tumpukan berikutnya muncul
  lastGapY: number;
  over: boolean;
}

export const newFlappy = (): FlappyState => ({
  y: ARENA / 2, vy: 0, started: false, speed: F_MIN_SPEED, dist: 0, score: 0, cols: [], next: 0, lastGapY: ARENA / 2, over: false,
});

export const gapFor = (score: number) => Math.max(MIN_GAP, START_GAP - score * 1.5);
export const speedFor = (score: number) => Math.min(F_MAX_SPEED, F_MIN_SPEED + score * 3);

export function spawnColumn(s: FlappyState, worldW: number, rnd: () => number) {
  const gap = gapFor(s.score);
  const lo = 12 + gap / 2, hi = ARENA - FLOOR - 12 - gap / 2; // sisakan tepi kardus minimal 12 px
  const from = Math.max(lo, s.lastGapY - MAX_SHIFT), to = Math.min(hi, s.lastGapY + MAX_SHIFT);
  const gapY = from + rnd() * (to - from);
  s.cols.push({ x: worldW + 20, gapY, gap, passed: false });
  s.lastGapY = gapY;
  s.next = SPACING;
}

export function collides(s: FlappyState): boolean {
  if (s.y + F_HIT_H / 2 >= ARENA - FLOOR) return true;
  const L = FX - F_HIT_W / 2, R = FX + F_HIT_W / 2, T = s.y - F_HIT_H / 2, B = s.y + F_HIT_H / 2;
  return s.cols.some((c) => c.x < R && c.x + COL_W > L && (T < c.gapY - c.gap / 2 || B > c.gapY + c.gap / 2));
}

/** Majukan game sebesar dt detik. flapped = baru mengepak, scored = baru melewati satu celah. */
export function stepFlappy(s: FlappyState, dt: number, flap: boolean, worldW: number, rnd: () => number = Math.random) {
  const ev = { flapped: false, scored: false };
  if (s.over) return ev;
  if (!s.started) {
    if (!flap) return ev; // melayang di tempat sampai kepakan pertama
    s.started = true;
    s.next = 140; // tumpukan pertama baru muncul setelah pemain sempat menyesuaikan
  }
  if (flap) { s.vy = -FLAP_V; ev.flapped = true; }
  s.vy = Math.min(MAX_FALL, s.vy + F_GRAVITY * dt);
  s.y += s.vy * dt;
  if (s.y < F_HIT_H / 2) { s.y = F_HIT_H / 2; if (s.vy < 0) s.vy = 0; } // langit-langit menahan, tidak mematikan
  s.speed = speedFor(s.score);
  const dx = s.speed * dt;
  s.dist += dx;
  for (const c of s.cols) {
    c.x -= dx;
    if (!c.passed && c.x + COL_W < FX - F_HIT_W / 2) { c.passed = true; s.score++; ev.scored = true; }
  }
  s.cols = s.cols.filter((c) => c.x + COL_W > -20);
  s.next -= dx;
  if (s.next <= 0) spawnColumn(s, worldW, rnd);
  if (collides(s)) s.over = true;
  return ev;
}
