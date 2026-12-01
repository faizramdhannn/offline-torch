import { timed } from "@/lib/cpuStats";
import { actorName } from '@/lib/authz';
import { jsonWithEtag } from '@/lib/etag';
import { NextRequest, NextResponse } from 'next/server';
import { getSheetData, appendSheetData, updateSheetRow } from '@/lib/sheets';

const SHEET = 'schedule_taft';

async function handleGET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const storeName = searchParams.get('store_name');
    const dateRanges = searchParams.getAll('date_range').filter(Boolean); // boleh lebih dari satu (jadwal bulanan = beberapa minggu)

    const data = await getSheetData(SHEET);
    const filtered = data.filter((row: any) => row.id);

    let result = filtered;
    if (storeName) {
      result = result.filter((r: any) => r.store_name?.toLowerCase() === storeName.toLowerCase());
    }
    if (dateRanges.length) {
      const set = new Set(dateRanges);
      result = result.filter((r: any) => set.has(r.date_range));
    }

    return jsonWithEtag(request, result);
  } catch (error) {
    console.error('Error fetching schedule:', error);
    return NextResponse.json({ error: 'Failed to fetch schedule' }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    const { date_range, taft_name, store_name, monday, tuesday, wednesday, thursday, friday, saturday, sunday } = body;
    const created_by = actorName(request);

    if (!date_range || !taft_name || !store_name) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Check if entry exists
    const existing = await getSheetData(SHEET);
    const existingIdx = existing.findIndex(
      (r: any) => r.date_range === date_range && r.taft_name === taft_name && r.store_name === store_name
    );

    const now = new Date().toISOString();
    const id = Date.now().toString();

    const row = [
      existingIdx === -1 ? id : existing[existingIdx].id,
      date_range,
      taft_name,
      store_name,
      monday || '',
      tuesday || '',
      wednesday || '',
      thursday || '',
      friday || '',
      saturday || '',
      sunday || '',
      existingIdx === -1 ? now : existing[existingIdx].created_at,
      existingIdx === -1 ? created_by : existing[existingIdx].created_by,
      now,
      created_by,
    ];

    if (existingIdx === -1) {
      await appendSheetData(SHEET, [row]);
    } else {
      await updateSheetRow(SHEET, existingIdx + 2, row);
    }

    return NextResponse.json({ success: true, id: row[0] });
  } catch (error) {
    console.error('Error saving schedule:', error);
    return NextResponse.json({ error: 'Failed to save schedule' }, { status: 500 });
  }
}

export const GET = timed("GET /api/attendance/schedule", handleGET);
export const POST = timed("POST /api/attendance/schedule", handlePOST);
