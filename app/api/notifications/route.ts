import { timed } from "@/lib/cpuStats";
import { actorName } from '@/lib/authz';
import { parseIdDateTime } from '@/lib/idDate';
import { NextRequest, NextResponse } from 'next/server';
import { getSheetData, appendSheetData } from '@/lib/sheets';
import { createNotification } from '@/lib/notifications';

// Batas jumlah notifikasi yang ditampilkan (terbaru), supaya dropdown tidak
// makin berat/panjang tanpa batas seiring waktu. Notifikasi lama tetap ada
// di sheet, cuma tidak ikut ditampilkan/dihitung di badge unread.
const MAX_NOTIFICATIONS = 30;

// created_at disimpan dalam format locale id-ID, contoh: "24 Jul 2026, 14.54.19".
// `new Date(...)` TIDAK bisa parse format ini langsung (jadi Invalid Date /
// NaN), yang bikin sort "terbaru dulu" diam-diam gagal dan balik ke urutan
// alami sheet (lama di atas). Normalisasi dulu sebelum di-parse — pola yang
// sama dipakai di beberapa halaman frontend (mis. material-issue) untuk
// masalah yang sama.
function parseCreatedAt(str: string): number {
  return parseIdDateTime(str); // mengenal bulan Indonesia (Agu, Okt, Des...)
}

// GET ?userName=xxx
// Menggabungkan notifikasi scope 'all' (custom broadcast dari admin) dengan
// scope 'user' yang target_user-nya = userName, lalu tandai masing-masing
// `read: boolean` berdasarkan sheet notification_reads (per-item, per-user).
async function handleGET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userName = (searchParams.get('userName') || '').trim();
    if (!userName) return NextResponse.json({ error: 'Missing userName' }, { status: 400 });

    const [allRows, reads] = await Promise.all([
      getSheetData('notifications'),
      getSheetData('notification_reads'),
    ]);

    const readSet = new Set(
      reads
        .filter((r: any) => r.user_name === userName)
        .map((r: any) => r.notification_id)
    );

    const visible = allRows.filter((n: any) => n.scope === 'all' || n.target_user === userName);

    const sorted = [...visible].sort((a: any, b: any) => {
      return parseCreatedAt(b.created_at) - parseCreatedAt(a.created_at);
    }).slice(0, MAX_NOTIFICATIONS);

    const result = sorted.map((n: any) => ({ ...n, read: readSet.has(n.id) }));
    return NextResponse.json(result);
  } catch (error) {
    console.error('GET notifications error:', error);
    return NextResponse.json({ error: 'Failed to fetch notifications' }, { status: 500 });
  }
}

// POST — dipakai HANYA oleh UI notifikasi custom (tombol "+" di dropdown bell,
// hanya muncul untuk user dengan akses user_setting — enforcement di client,
// sama seperti pola akses fitur lain di app ini). Selalu scope 'all'.
async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, message, createdBy } = body;
    if (!title || !message) {
      return NextResponse.json({ error: 'title & message wajib diisi' }, { status: 400 });
    }
    const id = await createNotification({
      scope: 'all',
      type: 'custom',
      title,
      message,
      sourceFeature: 'custom',
      createdBy,
    });
    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error('POST notifications error:', error);
    return NextResponse.json({ error: 'Failed to create notification' }, { status: 500 });
  }
}

// PUT — tandai SATU notifikasi sebagai sudah dibaca oleh SATU user.
// Body: { id: notification_id, userName }
async function handlePUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id } = body;
    const userName = actorName(request);
    if (!id || !userName) {
      return NextResponse.json({ error: 'Missing id/userName' }, { status: 400 });
    }

    const reads = await getSheetData('notification_reads', { skipCache: true });
    const already = reads.some((r: any) => r.notification_id === id && r.user_name === userName);
    if (already) return NextResponse.json({ success: true });

    const readId = `NR-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    await appendSheetData('notification_reads', [[readId, id, userName]]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PUT notifications error:', error);
    return NextResponse.json({ error: 'Failed to mark as read' }, { status: 500 });
  }
}

export const GET = timed("GET /api/notifications", handleGET);
export const POST = timed("POST /api/notifications", handlePOST);
export const PUT = timed("PUT /api/notifications", handlePUT);
