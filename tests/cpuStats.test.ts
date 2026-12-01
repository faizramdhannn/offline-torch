import { afterEach, describe, expect, it } from "vitest";
import { BOOT_LABEL, drainCpuStats, timed } from "@/lib/cpuStats";

const busy = (ms: number) => { const end = Date.now() + ms; while (Date.now() < end); };

describe("timed", () => {
  afterEach(() => { delete process.env.VERCEL; });

  it("tidak mencatat di luar Vercel dan meneruskan hasil handler", async () => {
    await expect(timed("GET /x", (a: number) => a + 1)(1)).resolves.toBe(2);
    expect(drainCpuStats()).toEqual([]);
  });

  it("mencatat panggilan, CPU, dan biaya awal instance; error tetap diteruskan", async () => {
    process.env.VERCEL = "1";
    await timed("GET /a", async () => busy(30))();
    await expect(timed("GET /b", async () => { throw new Error("gagal"); })()).rejects.toThrow("gagal");
    const stats = Object.fromEntries(drainCpuStats());
    expect(stats[BOOT_LABEL].calls).toBe(1);
    expect(stats["GET /a"].calls).toBe(1);
    expect(stats["GET /a"].cpu_ms).toBeGreaterThan(5);
    expect(stats["GET /b"].calls).toBe(1);
  });
});
