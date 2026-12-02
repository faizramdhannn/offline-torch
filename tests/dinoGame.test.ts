import { describe, expect, it } from "vitest";
import { GRAVITY, JUMP_V, MAX_SPEED, MIN_SPEED, hits, newGame, scoreOf, speedAt, step } from "../lib/dinoGame";

const W = 600;
const run = (s: ReturnType<typeof newGame>, sec: number, jumpAt: (t: number) => boolean = () => false) => {
  for (let t = 0; t < sec && !s.over; t += 1 / 60) step(s, 1 / 60, jumpAt(t), W, () => 0.5);
  return s;
};

describe("Torch Run", () => {
  it("lompatan mencapai puncak ± v²/2g lalu mendarat", () => {
    const s = newGame();
    step(s, 1 / 60, true, W);
    let max = 0;
    for (let i = 0; i < 90; i++) { step(s, 1 / 120, false, W); max = Math.max(max, s.y); }
    expect(max).toBeGreaterThan((JUMP_V ** 2 / (2 * GRAVITY)) * 0.9);
    expect(s.y).toBe(0);
  });

  it("tidak lompat → akhirnya menabrak", () => {
    expect(run(newGame(), 20).over).toBe(true);
  });

  it("melompat tepat waktu melewati rintangan", () => {
    const s = newGame();
    // lompat setiap kali rintangan terdekat sudah dekat
    for (let i = 0; i < 60 * 15 && !s.over; i++) {
      const near = s.obstacles.find((o) => o.x > 60 && o.x < 60 + s.speed * 0.28);
      step(s, 1 / 60, !!near, W, () => 0.1);
    }
    expect(s.over).toBe(false);
    expect(scoreOf(s)).toBeGreaterThan(100);
  });

  it("tabrakan hanya saat tumpang tindih", () => {
    const s = newGame();
    s.obstacles = [{ x: 300, w: 30, h: 40, kind: "bag" }];
    expect(hits(s)).toBe(false);
    s.obstacles[0].x = 60;
    expect(hits(s)).toBe(true);
    s.y = 80; // di atas rintangan
    expect(hits(s)).toBe(false);
  });

  it("kecepatan naik bertahap dan dibatasi", () => {
    expect(speedAt(0)).toBe(MIN_SPEED);
    expect(speedAt(1000)).toBeGreaterThan(speedAt(0));
    expect(speedAt(1e9)).toBe(MAX_SPEED);
  });
});
