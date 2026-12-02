import { describe, it, expect, vi, beforeEach } from "vitest";
import { cachedJson, clearMetaCache } from "@/lib/metaCache";

describe("cachedJson", () => {
  beforeEach(() => { clearMetaCache(); vi.restoreAllMocks(); });

  it("permintaan bersamaan ke URL yang sama hanya menembak sekali, dan hasilnya salinan", async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => [{ a: 1 }] }) as any);
    vi.stubGlobal("fetch", f);
    const [x, y] = await Promise.all([cachedJson("/m?type=a"), cachedJson("/m?type=a")]);
    expect(f).toHaveBeenCalledTimes(1);
    x[0].a = 99;
    expect(y[0].a).toBe(1);
    expect((await cachedJson("/m?type=a"))[0].a).toBe(1);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("gagal tidak disimpan sehingga bisa dicoba lagi", async () => {
    const f = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => ["ok"] });
    vi.stubGlobal("fetch", f);
    await expect(cachedJson("/m?type=b")).rejects.toThrow();
    expect(await cachedJson("/m?type=b")).toEqual(["ok"]);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
