import { describe, expect, it } from "vitest";
import { SFX } from "../lib/dinoSound";

describe("suara Torch Run", () => {
  it("tiap efek punya nada valid dengan volume kecil", () => {
    for (const [name, beeps] of Object.entries(SFX)) {
      expect(beeps.length, name).toBeGreaterThan(0);
      for (const b of beeps) {
        expect(b.f0).toBeGreaterThan(20);
        expect(b.f1).toBeGreaterThan(20); // exponentialRamp tidak boleh ke 0
        expect(b.dur).toBeGreaterThan(0);
        expect(b.vol ?? 0.06).toBeLessThanOrEqual(0.12);
      }
    }
  });
});
