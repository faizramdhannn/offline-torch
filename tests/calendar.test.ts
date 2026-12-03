import { describe, it, expect } from "vitest";
import { inMonths, monthCells, monthRange, normalizeDate, normalizeEventInput, parseLinks, phaseOf, rowToEvent, serializeLinks, toRowValues, visibleToStore, CALENDAR_COLUMNS } from "@/lib/calendar";

const base = { title: "Bazar", type: "event", start_date: "2026-12-10", end_date: "2026-12-14", stores: ["Torch Margonda"], links: [] };

describe("kalender offline", () => {
  it("tanggal manual di sheet dinormalisasi, yang tidak sah ditolak", () => {
    expect(normalizeDate("5/1/2026")).toBe("2026-01-05");
    expect(normalizeDate("2026-02-30")).toBe("");
  });
  it("link hanya http(s) dan bolak-balik utuh", () => {
    const links = [{ label: "Proposal", url: "https://x.id/a;b" }];
    expect(parseLinks(serializeLinks(links))).toEqual([{ label: "Proposal", url: "https://x.id/a%3Bb" }]);
    expect(parseLinks("Jahat|javascript:alert(1)")).toEqual([]);
  });
  it("input divalidasi dan menjadi baris A–Z", () => {
    const r = normalizeEventInput(base);
    expect(r.ok && r.v.store).toBe("margonda");
    expect(normalizeEventInput({ ...base, end_date: "2026-12-01" }).ok).toBe(false);
    expect(normalizeEventInput({ ...base, stores: [] }).ok).toBe(false);
    expect(normalizeEventInput({ ...base, links: [{ label: "x", url: "drive.google.com" }] }).ok).toBe(false);
    expect(toRowValues({ id: "1" })).toHaveLength(CALENDAR_COLUMNS.length);
  });
  it("detail proposal: label sheet dikenali, WA jadi 62, Not Join abu-abu", () => {
    const e = rowToEvent({ id: "1", start_date: "2026-11-05", benefit: "Full Rent (Cash)", proposal_status: "Not Join", sender_phone: "812-7174-1332" })!;
    expect([e.benefit, e.proposal_status, e.sender_phone]).toEqual(["full_rent", "not_join", "6281271741332"]);
    expect(phaseOf(e, "2026-11-01")).toBe("not_join");
    expect(CALENDAR_COLUMNS).toHaveLength(26);
  });
  it("baris terhapus tidak tampil", () => {
    expect(rowToEvent({ id: "1", start_date: "2026-12-10", deleted_at: "2026-12-11 10:00:00" })).toBeNull();
    expect(rowToEvent({ id: "1", start_date: "2026-12-10" })?.end_date).toBe("2026-12-10");
  });
  it("akun toko hanya melihat tokonya dan semua toko", () => {
    expect(visibleToStore(["all"], ["lembong"])).toBe(true);
    expect(visibleToStore(["margonda"], ["lembong", "Torch Lembong"])).toBe(false);
    expect(visibleToStore(["margonda"], ["x", "Torch Margonda"])).toBe(true);
  });
  it("rentang bulan, sel kalender, lintas bulan, dan fase", () => {
    expect(monthRange("2026-12", "2027-02")).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(monthRange("2026-01", "2030-01")).toHaveLength(12);
    expect(monthCells("2026-12").indexOf("2026-12-01")).toBe(1); // 1 Des 2026 = Selasa
    expect(inMonths({ start_date: "2026-12-28", end_date: "2027-01-03" }, "2027-01", "2027-01")).toBe(true);
    const e = { start_date: "2026-12-10", end_date: "2026-12-14", status: "terjadwal" };
    expect([phaseOf(e, "2026-12-03"), phaseOf(e, "2026-12-12"), phaseOf(e, "2026-12-20")]).toEqual(["akan_datang", "berlangsung", "lewat"]);
  });
});
