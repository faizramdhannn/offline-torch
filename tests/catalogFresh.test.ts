import { describe, expect, it } from "vitest";
import { isCatalogFresh } from "@/lib/catalogFresh";

const now = Date.parse("2026-12-02T03:00:00Z");
const meta = (updated_at: string, updated_by = "github-actions") => ({ updated_at, updated_by });

describe("isCatalogFresh", () => {
  it("melewati bila GitHub memperbarui kemarin walau jadwalnya telat", () => {
    expect(isCatalogFresh(meta("2026-12-01 12:45:00.123+00"), now)).toBe(true);
  });
  it("juga melewati bila baru di-refresh manual", () => {
    expect(isCatalogFresh(meta("2026-12-01 09:00:00+00", "faiz"), now)).toBe(true);
  });
  it("membuat ulang bila lebih dari 36 jam, belum pernah, atau hasil cron sendiri", () => {
    expect(isCatalogFresh(meta("2026-11-30 12:00:00+00"), now)).toBe(false);
    expect(isCatalogFresh(undefined, now)).toBe(false);
    expect(isCatalogFresh(meta("2026-12-01 03:00:00+00", "cron"), now)).toBe(false);
  });
});
