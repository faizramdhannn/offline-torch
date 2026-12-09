import type { UserRow } from "./users";
import { canSeeAllocation, steMissing } from "./trackingAllocation";
// Sheets dimuat dinamis: paket Google (±400 ms CPU saat cold start) tidak ikut dimuat untuk akun yang tak butuh angka ini.
let sheets: Promise<typeof import("./sheets")> | null = null;
const getSheetData = async (name: string) => (await (sheets ??= import("./sheets"))).getSheetData(name);

// Jumlah permintaan yang MENUNGGU tindakan, hanya untuk menu yang boleh diubah statusnya oleh user itu
// (flag yang sama dengan yang membuka tombol ubah status di halamannya). Dihitung dari data sheet yang
// sudah ter-cache server (5 menit), jadi tidak menambah panggilan Google Sheets.
export interface PendingCounts {
  cancel_order?: number;
  material_issue?: number;
  employee_discount?: number;
  shipment?: number;
  invoice?: number;
  allocation?: number;
}

const isTrue = (v: unknown) => v === "TRUE";
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

/** Apakah akun ini punya angka pending sama sekali (kalau tidak, /api/auth/me tak perlu memuat Sheets/cache). */
export const hasPendingScope = (u: UserRow) =>
  [u.edit_request, u.tracking_edit, u.material_issue_all, u.employee_discount_approval, u.invoice_approval, u.tracking_allocation, u.tracking_allocation_all].some(isTrue) || u.role === "super_admin" || u.role === "admin";

export async function computePending(user: UserRow): Promise<PendingCounts> {
  const out: PendingCounts = {};
  const jobs: Promise<void>[] = [];

  // Cancel Order: status "Pending" — untuk yang boleh mengubah status (edit_request).
  if (isTrue(user.edit_request)) {
    jobs.push(
      getSheetData("request_store").then((rows: any[]) => {
        out.cancel_order = rows.filter((r) => r.id && norm(r.status) === "pending").length;
      })
    );
  }

  // Shipment: status Pending (belum ada link resi/tracking, sama dengan filter "Pending" di halaman) — untuk tracking_edit.
  if (isTrue(user.tracking_edit)) {
    jobs.push(
      getSheetData("request_tracking").then((rows: any[]) => {
        out.shipment = rows.filter((r) => r.id && !String(r.link_tracking ?? "").trim()).length;
      })
    );
  }

  // Tracking Allocation: MR sudah Approved tapi STE belum dibuat — hanya baris yang boleh dilihat user (admin: semua).
  if (isTrue(user.tracking_allocation) || isTrue(user.tracking_allocation_all) || user.role === "super_admin" || user.role === "admin") {
    const all = user.role === "super_admin" || user.role === "admin" || isTrue(user.tracking_allocation_all);
    const names = [user.user_name, user.name].filter(Boolean);
    jobs.push(
      getSheetData("tracking_allocation").then((rows: any[]) => {
        out.allocation = rows.filter((r) => r.id && steMissing(r) && (all || canSeeAllocation(r, names))).length;
      })
    );
  }

  // Material Issue: grup (id) yang belum tuntas — persetujuan request/issue atau belum diproses (material_issue_all).
  if (isTrue(user.material_issue_all)) {
    jobs.push(
      getSheetData("material_issue").then((rows: any[]) => {
        const pending = new Set<string>();
        for (const r of rows) {
          if (!r.id) continue;
          if (norm(r.status_request) !== "approved" || norm(r.status_issue) !== "approved" || norm(r.has_processed) !== "true") {
            pending.add(String(r.id));
          }
        }
        out.material_issue = pending.size;
      })
    );
  }

  // Employee Discount: menunggu persetujuan (employee_discount_approval).
  if (isTrue(user.employee_discount_approval)) {
    jobs.push(
      getSheetData("request_discount").then((rows: any[]) => {
        const pending = new Set<string>();
        for (const r of rows) {
          if (r.id && (norm(r.status_request) === "need approval" || norm(r.status_request) === "")) pending.add(String(r.id));
        }
        out.employee_discount = pending.size;
      })
    );
  }

  // Invoice: dokumen berstatus Need Approval (Neon) — untuk pemegang invoice_approval.
  if (isTrue(user.invoice_approval) || user.role === "super_admin") {
    jobs.push(import("./invoices").then((m) => m.countNeedApproval()).then((n) => { out.invoice = n; }));
  }

  await Promise.all(jobs);
  return out;
}
