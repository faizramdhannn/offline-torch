import { timed } from "@/lib/cpuStats";
import { actorName } from '@/lib/authz';
import { windowOrOnly } from '@/lib/rowWindow';
import { parseIdDateTime } from '@/lib/idDate';
import { jsonWithEtag } from '@/lib/etag';
import { scopedParams } from "@/lib/authz";
import { NextRequest, NextResponse } from 'next/server';
import { getSheetData, appendSheetData, updateSheetRow, deleteSheetRows } from '@/lib/sheets';
import { uploadToGoogleDrive } from '@/lib/drive';
import { notifyUser } from '@/lib/notifications';
import { canSeeShipment } from '@/lib/shipmentVisibility';
import { validateTypeDetail } from '@/lib/shipmentType';
import { fillResiFromShipment } from '@/lib/allocationResi';

async function extractTextFromPdf(pdfBuffer: Buffer): Promise<string> {
  try {
    const { extractText } = await import('unpdf');
    const { text } = await extractText(new Uint8Array(pdfBuffer));
    const combined = Array.isArray(text) ? text.join('\n') : text;
    console.log('[unpdf] Extracted text (preview):', combined.substring(0, 400));
    return combined;
  } catch (e) {
    console.error('[unpdf] extractTextFromPdf error:', e);
    return '';
  }
}

async function extractTextFromImage(imageBuffer: Buffer): Promise<string> {
  try {
    const Tesseract = await import('tesseract.js');
    const { data: { text } } = await Tesseract.default.recognize(imageBuffer, 'eng', {
      logger: (m: any) => {
        if (m.status === 'recognizing text') {
          console.log(`[Tesseract] Progress: ${Math.round((m.progress || 0) * 100)}%`);
        }
      },
    });
    console.log('[Tesseract] Raw text (preview):', text.substring(0, 400));
    return text;
  } catch (e) {
    console.error('[Tesseract] extractTextFromImage error:', e);
    return '';
  }
}

async function extractTrackingNumber(fileBuffer: Buffer, mimeType: string): Promise<string> {
  let text = '';
  if (mimeType === 'application/pdf') {
    text = await extractTextFromPdf(fileBuffer);
  } else {
    text = await extractTextFromImage(fileBuffer);
  }
  if (!text) {
    console.warn('[OCR] No text extracted from file');
    return '';
  }
  const trackingNumber = parseTrackingNumber(text);
  console.log('[OCR] Extracted tracking number:', trackingNumber || '(not found)');
  return trackingNumber;
}

function parseTrackingNumber(text: string): string {
  const normalized = text.replace(/[^\S\n]+/g, ' ').trim();
  const patterns: RegExp[] = [
    /\b(99LP\d{10,15})\b/i,
    /\b(999\d{9,12})\b/,
    /\b(JP\d{10,14})\b/i,
    /\b(AA\d{10,14})\b/i,
    /\b(NVSID\d{8,14})\b/i,
    /\b([A-Z]{2,6}\d{10,16})\b/,
    /\b(\d{12,20})\b/,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match) return match[1].toUpperCase();
  }
  return '';
}

async function sendTelegramNotification(sender: string, trackingNumber: string): Promise<void> {
  const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
  const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
  const message = `Request pickup "${sender}" dengan no Resi "${trackingNumber}"`;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT_ID, text: message }),
    });
    const result = await res.json();
    if (!result.ok) console.error('[Telegram] Failed to send:', result);
    else console.log('[Telegram] Message sent successfully');
  } catch (e) {
    console.error('[Telegram] Error sending notification:', e);
  }
}

// ─── Column order (17 columns) ────────────────────────────────────────────
// 0  id             1  date          2  assigned_to    3  expedition
// 4  sender         5  receiver      6  weight         7  reason
// 8  type_reason    9  sales_order   10 link_tracking  11 tracking_number
// 12 request_by    13 update_by     14 created_at     15 update_at
// 16 has_processed
// ─────────────────────────────────────────────────────────────────────────

async function handleGET(request: NextRequest) {
  try {
    const searchParams = scopedParams(request);
    const username = searchParams.get('username');
    const userName = searchParams.get('userName') ?? '';
    const isTrackingEdit = searchParams.get('isTrackingEdit') === 'true';

    const data = await getSheetData('request_tracking');
    const filtered = data.filter((row: any) => row.id);
    // Hemat CPU/transfer: 120 hari terakhir + yang masih Pending (belum ada link resi). ?all=1 = semua.
    const windowed = windowOrOnly(filtered, request, {
      dateOf: (r: any) => r.created_at || r.date,
      keep: (r: any) => !String(r.link_tracking ?? '').trim(),
    });
    const sorted = windowed.sort((a: any, b: any) => {
      return parseIdDateTime(b.created_at) - parseIdDateTime(a.created_at);
    });

    if (isTrackingEdit) return jsonWithEtag(request, sorted);

    // Terlihat oleh pembuat request, toko pengirim, DAN toko penerima (lihat lib/shipmentVisibility.ts).
    const me = username || userName;
    const userFiltered = sorted.filter((row: any) => canSeeShipment(row, me));
    return jsonWithEtag(request, userFiltered);
  } catch (error) {
    console.error('Error fetching request tracking:', error);
    return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    const { date, assigned_to, expedition, sender, receiver, weight, reason, type_reason, sales_order, request_by } = body;

    if (!date || !assigned_to || !expedition || !sender || !receiver || !weight || !reason || !type_reason || !request_by) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const detailError = validateTypeDetail(type_reason, sales_order ?? '');
    if (detailError) return NextResponse.json({ error: detailError }, { status: 400 });

    const id = Date.now().toString();
    const now = new Date().toISOString();

    const newRow = [
      id, date, assigned_to, expedition, sender, receiver,
      weight, reason, type_reason, sales_order ?? '',
      '', '', request_by, request_by, now, now,
      'FALSE', // has_processed
    ];

    await appendSheetData('request_tracking', [newRow]);

    // Notifikasi in-app ke user yang di-assign (assigned_to di sini adalah
    // user_name, sama seperti yang dipakai push-notify sebelumnya).
    try {
      await notifyUser(assigned_to, {
        type: 'shipment_assigned',
        title: 'Request Shipment Baru',
        message: `${request_by} menugaskan kamu untuk resi ${expedition} → ${(receiver || '').split('\n')[0]}.`,
        sourceFeature: 'request_tracking',
        sourceId: id,
        createdBy: request_by,
      });
    } catch (err) {
      console.error('Failed to send shipment-assigned notification:', err);
    }

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error('Error creating request tracking:', error);
    return NextResponse.json({ error: 'Failed to create request' }, { status: 500 });
  }
}

async function handlePUT(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';

    let id: string, update_by: string;
    let date: string | undefined, assigned_to: string | undefined;
    let expedition: string | undefined, sender: string | undefined;
    let receiver: string | undefined, weight: string | undefined;
    let reason: string | undefined, type_reason: string | undefined;
    let sales_order: string | undefined, link_tracking: string | undefined;
    let has_processed: string | undefined;
    let newFile: File | null = null;
    let fileBuffer: ArrayBuffer | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      id = formData.get('id') as string;
      update_by = actorName(request);
      date = formData.get('date') as string | undefined;
      assigned_to = formData.get('assigned_to') as string | undefined;
      expedition = formData.get('expedition') as string | undefined;
      sender = formData.get('sender') as string | undefined;
      receiver = formData.get('receiver') as string | undefined;
      weight = formData.get('weight') as string | undefined;
      reason = formData.get('reason') as string | undefined;
      type_reason = formData.get('type_reason') as string | undefined;
      sales_order = formData.get('sales_order') as string | undefined;
      link_tracking = formData.get('link_tracking') as string | undefined;
      has_processed = formData.get('has_processed') as string | undefined;
      newFile = formData.get('file') as File | null;
      if (newFile && newFile.size > 0) {
        fileBuffer = await newFile.arrayBuffer();
      }
    } else {
      const body = await request.json();
      ({
        id, update_by, date, assigned_to, expedition, sender,
        receiver, weight, reason, type_reason, sales_order,
        link_tracking, has_processed,
      } = body);
    }

    const data = await getSheetData('request_tracking', { skipCache: true });
    const idx = data.findIndex((row: any) => row.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    const existing = data[idx];
    // Hanya saat tipe/isinya diubah (upload resi & toggle proses pada data lama tidak ikut ditolak).
    if (type_reason != null || sales_order != null) {
      const detailError = validateTypeDetail(type_reason ?? existing.type_reason ?? '', sales_order ?? existing.sales_order ?? '');
      if (detailError) return NextResponse.json({ error: detailError }, { status: 400 });
    }
    const rowIndex = idx + 2;
    const now = new Date().toISOString();

    let finalLinkTracking = link_tracking ?? existing.link_tracking ?? '';
    let trackingNumber: string = existing.tracking_number ?? '';

    if (newFile && newFile.size > 0 && fileBuffer) {
      const buf = Buffer.from(fileBuffer);
      const fileName = `tracking_${id}_${Date.now()}`;
      finalLinkTracking = await uploadToGoogleDrive(buf, fileName, newFile.type, 'request_tracking');

      const extracted = await extractTrackingNumber(buf, newFile.type);
      if (extracted) {
        trackingNumber = extracted;
        console.log(`[OCR] Success for ${id}: ${trackingNumber}`);
      } else {
        console.warn(`[OCR] Could not extract tracking number for ${id}`);
      }

      const currentExpedition = expedition ?? existing.expedition ?? '';
      if (currentExpedition.toLowerCase() === 'lion') {
        const senderName = sender ?? existing.sender ?? '';
        await sendTelegramNotification(senderName, trackingNumber || '-');
      }
    }

    const updatedRow = [
      id,
      date ?? existing.date,
      assigned_to ?? existing.assigned_to,
      expedition ?? existing.expedition,
      sender ?? existing.sender,
      receiver ?? existing.receiver,
      weight ?? existing.weight,
      reason ?? existing.reason,
      type_reason ?? existing.type_reason ?? '',
      sales_order ?? existing.sales_order ?? '',
      finalLinkTracking,
      trackingNumber,
      existing.request_by,
      update_by,
      existing.created_at,
      now,
      has_processed ?? existing.has_processed ?? 'FALSE',
    ];

    await updateSheetRow('request_tracking', rowIndex, updatedRow);

    // Resi baru + nomor MR/STE di shipment → isi resi di Tracking Allocation (hanya yang resinya kosong).
    if (newFile && newFile.size > 0 && trackingNumber) {
      await fillResiFromShipment(sales_order ?? existing.sales_order ?? '', trackingNumber);
    }

    // "Resi selesai" yang sebenarnya = resi/file BERHASIL di-upload (bukan
    // toggle has_processed terpisah, yang jarang dipakai di frontend). Kasih
    // tahu requester begitu resi sudah diinput oleh yang menangani.
    if (newFile && newFile.size > 0 && fileBuffer) {
      try {
        await notifyUser(existing.request_by, {
          type: 'shipment_resi_uploaded',
          title: 'Resi Sudah Diupload',
          message: `Resi ${trackingNumber || '-'} untuk ${existing.expedition || ''} (${(existing.receiver || '').split('\n')[0]}) sudah diinput oleh ${update_by}.`,
          sourceFeature: 'request_tracking',
          sourceId: id,
          createdBy: update_by,
        });
      } catch (err) {
        console.error('Failed to send shipment resi-uploaded notification:', err);
      }
    }

    const finalHasProcessed = has_processed ?? existing.has_processed ?? 'FALSE';
    if (finalHasProcessed === 'TRUE' && existing.has_processed !== 'TRUE') {
      try {
        await notifyUser(existing.request_by, {
          type: 'shipment_completed',
          title: 'Shipment selesai',
          message: `Pengiriman untuk ${existing.receiver || existing.sender || id} sudah selesai diproses.`,
          sourceFeature: 'request_tracking',
          sourceId: id,
          createdBy: update_by,
        });
      } catch (err) {
        console.error('Failed to send shipment completed notification:', err);
      }
    }

    return NextResponse.json({
      success: true,
      link_tracking: finalLinkTracking,
      tracking_number: trackingNumber,
    });
  } catch (error) {
    console.error('Error updating request tracking:', error);
    return NextResponse.json({ error: 'Failed to update request' }, { status: 500 });
  }
}

async function handleDELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const data = await getSheetData('request_tracking', { skipCache: true });
    const idx = data.findIndex((row: any) => row.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    const rowIndex = idx + 2;
    await deleteSheetRows('request_tracking', [rowIndex]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting request tracking:', error);
    return NextResponse.json({ error: 'Failed to delete request' }, { status: 500 });
  }
}

export const GET = timed("GET /api/request-tracking", handleGET);
export const POST = timed("POST /api/request-tracking", handlePOST);
export const PUT = timed("PUT /api/request-tracking", handlePUT);
export const DELETE = timed("DELETE /api/request-tracking", handleDELETE);
