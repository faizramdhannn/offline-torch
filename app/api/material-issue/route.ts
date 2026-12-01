import { timed } from "@/lib/cpuStats";
import { actorName } from '@/lib/authz';
import { windowOrOnly } from '@/lib/rowWindow';
import { parseIdDateTime } from '@/lib/idDate';
import { jsonWithEtag } from '@/lib/etag';
import { scopedParams } from "@/lib/authz";
import { NextRequest, NextResponse } from 'next/server';
import { getSheetData, appendSheetData, updateSheetRow, updateMultipleSheetRows, deleteSheetRows } from '@/lib/sheets';
import { notifyUser } from '@/lib/notifications';

// ── helpers ──────────────────────────────────────────────────────────────────
function toJakartaTimestamp(): string {
  return new Date().toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false, timeZone: 'Asia/Jakarta',
  });
}

// Notifikasi ke pembuat request begitu status_request/status_issue berubah
// jadi 'Approved' — dipanggil dari SEMUA mode yang bisa mengubah field ini
// (group-meta MAUPUN group-items, lewat form Edit), supaya tidak ada jalur
// yang diam-diam bypass notifikasi (kasus yang sama pernah kejadian di
// request-tracking — approve lewat Edit form dulu tidak ikut memicu notif).
async function notifyMaterialIssueApproval(
  meta: any,
  fields: { status_request?: string; status_issue?: string },
  update_by: string | undefined,
  id: string
) {
  try {
    if (fields.status_request === 'Approved' && meta.status_request !== 'Approved') {
      await notifyUser(meta.created_by, {
        type: 'material_issue_request_approved',
        title: 'Material Issue: Request Approved',
        message: `Request material issue ${id} sudah di-approve.`,
        sourceFeature: 'material_issue',
        sourceId: id,
        createdBy: update_by,
      });
    }
    if (fields.status_issue === 'Approved' && meta.status_issue !== 'Approved') {
      await notifyUser(meta.created_by, {
        type: 'material_issue_issue_approved',
        title: 'Material Issue: Issue Approved',
        message: `Issue material issue ${id} sudah di-approve.`,
        sourceFeature: 'material_issue',
        sourceId: id,
        createdBy: update_by,
      });
    }
  } catch (err) {
    console.error('Failed to send material-issue notification:', err);
  }
}

// Baris di sheet diidentifikasi secara unik oleh kombinasi (id, item_sku),
// karena satu "group" (id sama) bisa berisi banyak item_sku berbeda.
function findRowIndex(rows: any[], id: string, sku?: string | null): number {
  if (sku) {
    return rows.findIndex((r: any) => r.id === id && r.item_sku === sku);
  }
  return rows.findIndex((r: any) => r.id === id);
}

function findGroupIndexes(rows: any[], id: string): number[] {
  return rows
    .map((r: any, i: number) => (r.id === id ? i : -1))
    .filter((i: number) => i !== -1);
}


function buildRow(existing: any, fields: any, update_by: string | undefined, now: string): any[] {
  return [
    existing.id,
    fields.name ?? existing.name,
    fields.assigned_to ?? existing.assigned_to ?? '',
    fields.user_name ?? existing.user_name,
    fields.item_sku ?? existing.item_sku,
    fields.item_name ?? existing.item_name,
    fields.item_qty ?? existing.item_qty,
    fields.item_hpj ?? existing.item_hpj,
    fields.request_by ?? existing.request_by,
    fields.request_number ?? existing.request_number,
    fields.status_request ?? existing.status_request ?? 'Need Approval',
    fields.issue_number ?? existing.issue_number,
    fields.status_issue ?? existing.status_issue ?? 'Need Approval',
    fields.type_reason ?? existing.type_reason,
    fields.reason ?? existing.reason,
    fields.has_processed ?? existing.has_processed,
    existing.created_by,
    update_by ?? existing.update_by ?? '',
    existing.created_at,
    now,
  ];
}

// ── GET ───────────────────────────────────────────────────────────────────────
async function handleGET(request: NextRequest) {
  try {
    const searchParams = scopedParams(request);
    const userName = searchParams.get('userName') || '';
    const isAll = searchParams.get('isAll') === 'true';

    const rows = await getSheetData('material_issue');

    const scoped = isAll
      ? rows
      : rows.filter((r: any) => r.created_by === userName);
    // Hemat CPU/transfer: 120 hari terakhir + yang belum tuntas (request/issue belum Approved atau belum diproses). ?all=1 = semua.
    const filtered = windowOrOnly(scoped, request, {
      dateOf: (r: any) => r.created_at,
      keep: (r: any) =>
        String(r.status_request || 'Need Approval') !== 'Approved' ||
        String(r.status_issue || 'Need Approval') !== 'Approved' ||
        String(r.has_processed).toUpperCase() !== 'TRUE',
    });

    const sorted = [...filtered].sort((a: any, b: any) => {
      const tA = parseIdDateTime(a.created_at);
      const tB = parseIdDateTime(b.created_at);
      return tB - tA;
    });

    return jsonWithEtag(request, sorted);
  } catch (error) {
    console.error('GET material_issue error:', error);
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 });
  }
}

// ── POST ──────────────────────────────────────────────────────────────────────
// POST selalu berarti "buat baris baru" (insert), baik untuk create issue baru
// maupun untuk re-create baris saat proses edit (setelah baris lama dihapus
// lewat DELETE whole-group). Endpoint ini TIDAK melakukan upsert/update sama
// sekali — tanggung jawab memastikan tidak ada duplikat ada di pemanggil
// (client), yaitu dengan memanggil DELETE dulu untuk seluruh baris lama
// sebelum POST.
async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    const items: any[] = Array.isArray(body) ? body : [body];

    const now = toJakartaTimestamp();
    const rows = items.map((item) => [
      item.id,
      item.name,
      item.assigned_to || '',
      item.user_name,
      item.item_sku,
      item.item_name,
      item.item_qty,
      item.item_hpj,
      item.request_by,
      item.request_number,
      item.status_request || 'Need Approval',
      item.issue_number,
      item.status_issue || 'Need Approval',
      item.type_reason,
      item.reason,
      item.has_processed || 'FALSE',
      item.created_by,
      item.update_by || '',
      item.created_at || now,
      now,
    ]);

    await appendSheetData('material_issue', rows);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('POST material_issue error:', error);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}

// ── PUT ───────────────────────────────────────────────────────────────────────
// Empat mode, dibedakan lewat field `mode` di body:
//
// 1) mode: "row" (default kalau item_sku diisi)
//    Body: { id, item_sku, update_by, ...fields }
//    Update SATU baris spesifik (id + item_sku). Dipakai untuk kasus yang
//    benar-benar perlu menyentuh satu baris saja.
//
// 2) mode: "group-status"
//    Body: { id, update_by, has_processed }
//    Set has_processed yang SAMA untuk SEMUA baris dalam group (TRUE semua
//    atau FALSE semua). Dipakai oleh toggle status di tabel utama.
//
// 3) mode: "group-meta"
//    Body: { id, update_by, request_by?, request_number?, status_request?,
//            issue_number?, status_issue?, type_reason?, reason?, assigned_to? }
//    Update field METADATA yang sama di semua baris group (request_by,
//    request_number, status_request, issue_number, status_issue, type_reason,
//    reason, assigned_to) TANPA menyentuh item_sku / item_name / item_qty /
//    item_hpj / has_processed per baris. Dipakai ketika hanya field-field ini
//    yang berubah, tanpa perlu delete+recreate seluruh item.
//
// 4) mode: "group-items"
//    Body: { id, update_by, items: [...], ...metaFields, has_processed? }
//    Update SUSUNAN ITEM dalam group (tambah/kurang/ganti SKU) sekaligus
//    metadata-nya, tetapi IN-PLACE — baris yang masih kepakai ditulis ulang
//    di posisi yang sama (created_at tidak berubah), bukan dihapus lalu
//    di-append ulang di akhir sheet. Dipakai oleh form edit di halaman utama
//    sebagai pengganti pola lama DELETE-seluruh-group lalu POST-ulang, yang
//    menyebabkan baris pindah ke bawah sheet dan created_at hilang.
async function handlePUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, item_sku, mode, ...fields } = body;
    const update_by = actorName(request);

    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    const rows = await getSheetData('material_issue', { skipCache: true });
    const now = toJakartaTimestamp();

    const resolvedMode: string = mode || (item_sku ? 'row' : 'group-status');

    // ── Mode 1: update satu baris spesifik ──────────────────────────────────
    if (resolvedMode === 'row') {
      const idx = findRowIndex(rows, id, item_sku);
      if (idx === -1) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }
      const updatedRow = buildRow(rows[idx], fields, update_by, now);
      await updateSheetRow('material_issue', idx + 2, updatedRow);
      return NextResponse.json({ success: true, updated: 1 });
    }

    // ── Mode 2 & 3 butuh seluruh baris dalam group ──────────────────────────
    const groupIndexes = findGroupIndexes(rows, id);
    if (groupIndexes.length === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // ── Mode 2: toggle status untuk seluruh group ───────────────────────────
    if (resolvedMode === 'group-status') {
      if (fields.has_processed === undefined) {
        return NextResponse.json({ error: 'Missing has_processed' }, { status: 400 });
      }
      // Satu request batchUpdate untuk semua baris dalam group, bukan banyak
      // request paralel — supaya tidak kena rate limit Sheets API saat
      // group berisi banyak baris (puluhan item).
      const updates = groupIndexes.map((idx) => ({
        rowIndex: idx + 2,
        data: buildRow(rows[idx], { has_processed: fields.has_processed }, update_by, now),
      }));
      await updateMultipleSheetRows('material_issue', updates);
      return NextResponse.json({ success: true, updated: groupIndexes.length });
    }

    // ── Mode 3: update metadata group (tidak menyentuh data per-item) ──────
    if (resolvedMode === 'group-meta') {
      const metaFields = {
        request_by: fields.request_by,
        request_number: fields.request_number,
        status_request: fields.status_request,
        issue_number: fields.issue_number,
        status_issue: fields.status_issue,
        type_reason: fields.type_reason,
        reason: fields.reason,
        assigned_to: fields.assigned_to,
      };
      const updates = groupIndexes.map((idx) => ({
        rowIndex: idx + 2,
        data: buildRow(rows[idx], metaFields, update_by, now),
      }));
      await updateMultipleSheetRows('material_issue', updates);
      await notifyMaterialIssueApproval(rows[groupIndexes[0]], fields, update_by, id);
      return NextResponse.json({ success: true, updated: groupIndexes.length });
    }

    // ── Mode 4: replace seluruh item dalam group, TAPI in-place ─────────────
    // Dipakai saat proses edit yang mengubah susunan item (tambah/kurang/ganti
    // SKU). Berbeda dari pola lama (DELETE seluruh group lalu POST ulang),
    // mode ini:
    //   - menulis ulang baris yang masih ada di POSISI YANG SAMA (tidak pindah
    //     ke bawah sheet), dan created_at baris itu dipertahankan dari data
    //     existing — TIDAK ikut berubah hanya karena item di baris itu diganti.
    //   - kalau item baru lebih BANYAK dari slot lama → sisanya di-append di
    //     akhir sheet (baris baru memang baris baru, created_at = sekarang).
    //   - kalau item baru lebih SEDIKIT dari slot lama → slot sisa benar-benar
    //     dihapus (shift-up), bukan cuma dikosongkan, supaya tidak ada baris
    //     kosong nyangkut di tengah sheet.
    // Body: { id, update_by, items: [{ item_sku, item_name, item_qty, item_hpj }],
    //         request_by?, request_number?, status_request?, issue_number?,
    //         status_issue?, type_reason?, reason?, assigned_to?, has_processed? }
    if (resolvedMode === 'group-items') {
      const items: any[] = Array.isArray(fields.items) ? fields.items : [];
      if (items.length === 0) {
        return NextResponse.json({ error: 'Missing items' }, { status: 400 });
      }

      const metaFields = {
        request_by: fields.request_by,
        request_number: fields.request_number,
        status_request: fields.status_request,
        issue_number: fields.issue_number,
        status_issue: fields.status_issue,
        type_reason: fields.type_reason,
        reason: fields.reason,
        assigned_to: fields.assigned_to,
        has_processed: fields.has_processed,
      };

      // Baris existing dalam group ini, urut sesuai posisi asli di sheet.
      const existingRows = groupIndexes.map((idx) => ({ idx, row: rows[idx] }));

      const updates: { rowIndex: number; data: any[] }[] = [];
      const toAppend: any[][] = [];
      const reused = Math.min(existingRows.length, items.length);

      // Tulis ulang slot lama yang masih kepakai — in-place, created_at tetap.
      for (let i = 0; i < reused; i++) {
        const { idx, row: existingRow } = existingRows[i];
        const itemFields = { ...metaFields, ...items[i] };
        updates.push({
          rowIndex: idx + 2,
          data: buildRow(existingRow, itemFields, update_by, now),
        });
      }

      if (items.length > existingRows.length) {
        // Item baru lebih banyak → sisanya jadi baris baru (append).
        const base = existingRows[0]?.row ?? {};
        for (let i = existingRows.length; i < items.length; i++) {
          const itemFields = { ...metaFields, ...items[i] };
          const newRow = buildRow(
            { ...base, id, created_at: now, created_by: base.created_by ?? update_by },
            itemFields,
            update_by,
            now
          );
          toAppend.push(newRow);
        }
      } else if (existingRows.length > items.length) {
        // Item baru lebih sedikit → slot sisa dihapus beneran (shift-up).
        const toDelete = existingRows.slice(reused).map(({ idx }) => idx + 2);
        await deleteSheetRows('material_issue', toDelete);
      }

      if (updates.length > 0) {
        await updateMultipleSheetRows('material_issue', updates);
      }
      if (toAppend.length > 0) {
        await appendSheetData('material_issue', toAppend);
      }

      await notifyMaterialIssueApproval(rows[groupIndexes[0]], fields, update_by, id);

      return NextResponse.json({
        success: true,
        updated: updates.length,
        appended: toAppend.length,
        deleted: Math.max(0, existingRows.length - items.length),
      });
    }

    return NextResponse.json({ error: 'Unknown mode' }, { status: 400 });
  } catch (error) {
    console.error('PUT material_issue error:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

// ── DELETE ────────────────────────────────────────────────────────────────────
// Dua mode:
// 1) DELETE ?id=xxx&sku=yyy   → hapus SATU baris spesifik (id + item_sku).
// 2) DELETE ?id=xxx           → hapus SEMUA baris dalam group itu (clear whole
//    group). Mode ini dipakai saat proses edit / delete group, supaya tidak
//    perlu loop per item dari sisi client dan tidak bergantung pada SKU lama
//    yang mungkin sudah stale di state browser.
async function handleDELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const sku = searchParams.get('sku');
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const rows = await getSheetData('material_issue', { skipCache: true });

    if (sku) {
      const idx = findRowIndex(rows, id, sku);
      if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });

      await deleteSheetRows('material_issue', [idx + 2]);
      return NextResponse.json({ success: true, deleted: 1 });
    }

    const groupIndexes = findGroupIndexes(rows, id);
    if (groupIndexes.length === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    await deleteSheetRows('material_issue', groupIndexes.map((idx) => idx + 2));

    return NextResponse.json({ success: true, deleted: groupIndexes.length });
  } catch (error) {
    console.error('DELETE material_issue error:', error);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}

export const GET = timed("GET /api/material-issue", handleGET);
export const POST = timed("POST /api/material-issue", handlePOST);
export const PUT = timed("PUT /api/material-issue", handlePUT);
export const DELETE = timed("DELETE /api/material-issue", handleDELETE);
