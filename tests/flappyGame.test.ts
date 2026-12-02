import { describe, expect, it } from "vitest";
import { ARENA, COL_W, FLOOR, FX, MAX_SHIFT, MIN_GAP, START_GAP, collides, gapFor, newFlappy, spawnColumn, speedFor, stepFlappy } from "../lib/flappyGame";

const W = 600;

describe("Flappy Torch", () => {
  it("melayang diam sampai kepakan pertama", () => {
    const s = newFlappy();
    for (let i = 0; i < 120; i++) stepFlappy(s, 1 / 60, false, W);
    expect(s.started).toBe(false);
    expect(s.y).toBe(ARENA / 2);
    expect(s.dist).toBe(0);
  });

  it("kepakan menaikkan, lalu jatuh oleh gravitasi", () => {
    const s = newFlappy();
    const y0 = s.y;
    stepFlappy(s, 1 / 60, true, W);
    for (let i = 0; i < 12; i++) stepFlappy(s, 1 / 60, false, W);
    expect(s.y).toBeLessThan(y0);
    for (let i = 0; i < 180 && !s.over; i++) stepFlappy(s, 1 / 60, false, W);
    expect(s.over).toBe(true); // jatuh ke lantai
  });

  it("langit-langit menahan pemain tanpa mematikan", () => {
    const s = newFlappy();
    for (let i = 0; i < 40; i++) stepFlappy(s, 1 / 60, true, W, () => 0.5);
    expect(s.y).toBeGreaterThan(0);
    expect(s.over).toBe(false);
  });

  it("celah selalu di dalam arena dan selisih antar tumpukan terbatas", () => {
    const s = newFlappy();
    for (let i = 0; i < 300; i++) {
      const prev = s.lastGapY;
      spawnColumn(s, W, i % 3 === 0 ? () => 0 : i % 3 === 1 ? () => 1 : Math.random);
      const c = s.cols[s.cols.length - 1];
      expect(c.gapY - c.gap / 2).toBeGreaterThanOrEqual(11.99);
      expect(c.gapY + c.gap / 2).toBeLessThanOrEqual(ARENA - FLOOR - 11.99);
      expect(Math.abs(c.gapY - prev)).toBeLessThanOrEqual(MAX_SHIFT + 1e-9);
      s.score = i; // celah ikut menyempit
    }
  });

  it("celah menyempit sampai batas, kecepatan naik sampai batas", () => {
    expect(gapFor(0)).toBe(START_GAP);
    expect(gapFor(1000)).toBe(MIN_GAP);
    expect(speedFor(1000)).toBeLessThanOrEqual(250);
    expect(speedFor(10)).toBeGreaterThan(speedFor(0));
  });

  it("menabrak kardus di atas/bawah celah, lolos bila di tengah celah", () => {
    const s = newFlappy();
    s.cols = [{ x: FX - COL_W / 2, gapY: 80, gap: 90, passed: false }];
    s.y = 80; expect(collides(s)).toBe(false);
    s.y = 30; expect(collides(s)).toBe(true);
    s.y = 130; expect(collides(s)).toBe(true);
  });

  it("melewati celah menambah skor satu kali", () => {
    const s = newFlappy();
    s.started = true; s.y = 80;
    s.cols = [{ x: FX + 10, gapY: 80, gap: 100, passed: false }];
    let scored = 0;
    for (let i = 0; i < 90; i++) {
      s.vy = 0; s.y = 80; // tahan di tengah celah
      if (stepFlappy(s, 1 / 60, false, W, () => 0.5).scored) scored++;
    }
    expect(scored).toBe(1);
    expect(s.score).toBe(1);
  });
});
