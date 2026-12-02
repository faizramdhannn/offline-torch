import { describe, it, expect, vi, beforeEach } from "vitest";

const calls: string[] = [];
let rows: any[] = [{ id: "1", name: "Toko A", user_name: "toko-a", password: "x", perms: { dashboard: "TRUE" }, role: "store", active: true, sessions_valid_after: 0 }];
vi.mock("../lib/neon", () => ({
  ensureOnce: async () => {},
  sql: async (strings: TemplateStringsArray) => {
    const q = strings.join("?");
    calls.push(q.trim().split(/\s+/).slice(0, 2).join(" "));
    return /^\s*SELECT/i.test(q) ? rows : [];
  },
}));
vi.mock("../lib/usersFallback", () => ({ dbMarkedDown: () => false, isDbUnavailable: () => false, markDbDown: () => {}, sheetUsers: async () => [] }));

import { getUserCached, invalidateUserCache, updateUserProfile } from "../lib/users";
import { hasPendingScope } from "../lib/pendingCounts";

beforeEach(() => { calls.length = 0; invalidateUserCache(); });
const selects = () => calls.filter((c) => /^SELECT/i.test(c)).length;

describe("getUserCached (jalur sesi)", () => {
  it("panggilan beruntun hanya query Neon sekali", async () => {
    const a = await getUserCached("toko-a");
    const b = await getUserCached("toko-a");
    expect(a?.user_name).toBe("toko-a");
    expect(b).toBe(a);
    expect(selects()).toBe(1);
  });

  it("penulisan profil membatalkan cache", async () => {
    await getUserCached("toko-a");
    await updateUserProfile("toko-a", { name: "Baru" });
    await getUserCached("toko-a");
    expect(selects()).toBe(2);
  });

  it("user tidak ditemukan tidak ditahan di cache", async () => {
    rows = [];
    expect(await getUserCached("hantu")).toBeNull();
    await getUserCached("hantu");
    expect(selects()).toBe(2);
  });
});

describe("hasPendingScope", () => {
  const u = (o: Record<string, string>) => ({ role: "store", ...o }) as any;
  it("akun tanpa izin terkait tidak butuh angka pending", () => {
    expect(hasPendingScope(u({}))).toBe(false);
    expect(hasPendingScope(u({ edit_request: "FALSE" }))).toBe(false);
  });
  it("izin terkait atau super admin butuh", () => {
    expect(hasPendingScope(u({ tracking_edit: "TRUE" }))).toBe(true);
    expect(hasPendingScope({ role: "super_admin" } as any)).toBe(true);
  });
});
