// Logika murni game lari "Torch Run" di banner Dashboard (tanpa DOM/canvas, supaya bisa dites).
// Satuan: piksel dan detik. y = tinggi pemain dari tanah (0 = menapak), tanah = garis di GROUND px dari dasar arena.
export const GROUND = 26;
export const PLAYER_X = 72;
export const GRAVITY = 2600;
export const JUMP_V = 800;
export const HIT_W = 26; // kotak tabrak pemain (lebih kecil dari gambar supaya terasa adil)
export const HIT_H = 40;
export const MIN_SPEED = 300;
export const MAX_SPEED = 700;

export type ObKind = "bag" | "case" | "pair";
export interface Obstacle { x: number; w: number; h: number; kind: ObKind }
export interface GameState {
  y: number;
  vy: number;
  speed: number;
  dist: number;
  obstacles: Obstacle[];
  gap: number; // sisa jarak sebelum rintangan berikutnya muncul
  over: boolean;
}

export const newGame = (): GameState => ({ y: 0, vy: 0, speed: MIN_SPEED, dist: 0, obstacles: [], gap: 420, over: false });

export const scoreOf = (s: Pick<GameState, "dist">) => Math.floor(s.dist / 12);
export const speedAt = (dist: number) => Math.min(MAX_SPEED, MIN_SPEED + dist * 0.02);

// Lama di udara ≈ 0,62 dtk, jadi jarak lompat = speed × 0,62; jarak antar rintangan dijaga lebih panjang dari itu.
const AIR_TIME = (2 * JUMP_V) / GRAVITY;

export function spawn(s: GameState, worldW: number, rnd: () => number) {
  const r = rnd();
  const ob: Obstacle = r < 0.45 ? { x: worldW + 20, w: 28, h: 36, kind: "bag" } : r < 0.8 ? { x: worldW + 20, w: 34, h: 52, kind: "case" } : { x: worldW + 20, w: 78, h: 40, kind: "pair" } // ransel 28 + celah 18 + koper 32;
  s.obstacles.push(ob);
  s.gap = s.speed * AIR_TIME + 130 + ob.w + rnd() * 240;
}

export function hits(s: GameState): boolean {
  const L = PLAYER_X - HIT_W / 2 + 3, R = PLAYER_X + HIT_W / 2 - 3, T = s.y + HIT_H - 3;
  return s.obstacles.some((o) => o.x + 3 < R && o.x + o.w - 3 > L && s.y < o.h - 3 && T > 0);
}

/** Majukan game sebesar dt detik. Mengembalikan true bila pemain baru saja melompat. */
export function step(s: GameState, dt: number, jump: boolean, worldW: number, rnd: () => number = Math.random): boolean {
  if (s.over) return false;
  let jumped = false;
  if (jump && s.y === 0) { s.vy = JUMP_V; jumped = true; }
  s.vy -= GRAVITY * dt;
  s.y += s.vy * dt;
  if (s.y <= 0) { s.y = 0; s.vy = 0; }
  s.speed = speedAt(s.dist);
  const dx = s.speed * dt;
  s.dist += dx;
  for (const o of s.obstacles) o.x -= dx;
  s.obstacles = s.obstacles.filter((o) => o.x + o.w > -20);
  s.gap -= dx;
  if (s.gap <= 0) spawn(s, worldW, rnd);
  if (hits(s)) s.over = true;
  return jumped;
}
