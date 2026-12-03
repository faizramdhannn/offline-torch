import { timed } from "@/lib/cpuStats";
import { actorName, sessionUser } from '@/lib/authz';
import { jsonWithEtag } from '@/lib/etag';
import { scopedParams } from "@/lib/authz";
import { NextRequest, NextResponse } from 'next/server';
import { getSheetData, appendSheetData, updateSheetRow, deleteSheetRows } from '@/lib/sheets';
import { uploadToGoogleDrive } from '@/lib/drive';
import { MAX_CANVASSERS, splitNames } from '@/lib/canvassers';

// Akun Store/Merchant hanya boleh mengubah/menghapus entri tokonya sendiri (kolom store = user_name);
// akun lain (admin/pengelola) bebas. Ditegakkan di server — tombol di UI hanya soal tampilan.
async function forbiddenFor(request: NextRequest, entryStore: string): Promise<NextResponse | null> {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: 'Sesi tidak valid' }, { status: 401 });
  if ((user.role === 'store' || user.role === 'merchant') && String(entryStore || '').trim().toLowerCase() !== String(user.user_name || '').trim().toLowerCase()) {
    return NextResponse.json({ error: 'Anda hanya bisa mengubah entri toko sendiri' }, { status: 403 });
  }
  return null;
}

// Canvasser dipilih dari daftar Taft: 1–4 orang, dipisah " & ".
function badCanvasser(value: string): NextResponse | null {
  const n = splitNames(value || '').length;
  return n >= 1 && n <= MAX_CANVASSERS ? null : NextResponse.json({ error: `Canvasser wajib diisi 1–${MAX_CANVASSERS} orang` }, { status: 400 });
}

async function handleGET(request: NextRequest) {
  try {
    const searchParams = scopedParams(request);
    const username = searchParams.get('username');
    
    if (!username) {
      return NextResponse.json(
        { error: 'Username is required' },
        { status: 400 }
      );
    }

    const data = await getSheetData('canvasing_store');
    
    // Check if user owns a store (username matches store column)
    const userStore = data.find((item: any) => 
      item.store.toLowerCase() === username.toLowerCase()
    );
    
    if (userStore) {
      // User owns a store - show only their data
      const filteredData = data.filter((item: any) => 
        item.store.toLowerCase() === username.toLowerCase()
      );
      return jsonWithEtag(request, {
        isOwner: true,
        storeName: username,
        data: filteredData,
      });
    } else {
      // User doesn't own a store - show all data (admin view)
      return jsonWithEtag(request, {
        isOwner: false,
        data: data,
      });
    }
  } catch (error) {
    console.error('Error fetching canvasing data:', error);
    return NextResponse.json(
      { error: 'Failed to fetch canvasing data' },
      { status: 500 }
    );
  }
}

async function handlePOST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const store = formData.get('store') as string;
    const name = formData.get('name') as string;
    const contact_person = formData.get('contact_person') as string;
    const category = formData.get('category') as string;
    const sub_category = formData.get('sub_category') as string;
    const canvasser = formData.get('canvasser') as string;
    const visit_at = formData.get('visit_at') as string;
    const result_status = formData.get('result_status') as string;
    const notes = formData.get('notes') as string;
    const username = actorName(request);
    const invalid = badCanvasser(canvasser);
    if (invalid) return invalid;
    
    // Handle multiple files
    const files: File[] = [];
    let fileIndex = 0;
    while (formData.has(`file_${fileIndex}`)) {
      const file = formData.get(`file_${fileIndex}`) as File;
      if (file) files.push(file);
      fileIndex++;
    }

    const id = Date.now().toString();
    const now = new Date().toISOString();
    
    // Upload files to Google Drive
    let imageUrls: string[] = [];
    if (files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const fileName = `${id}_${i + 1}_${name.replace(/\s+/g, '_')}`;
        const fileBuffer = await file.arrayBuffer();
        const url = await uploadToGoogleDrive(
          Buffer.from(fileBuffer),
          fileName,
          file.type,
          'canvasing'
        );
        imageUrls.push(url);
      }
    }
    
    // Join URLs with semicolon separator
    const image_url = imageUrls.join(';');

    const newEntry = [
      id,
      store,
      name,
      contact_person || '',
      category,
      sub_category,
      canvasser,
      visit_at,
      result_status,
      notes,
      image_url,
      now,
      now,
    ];

    await appendSheetData('canvasing_store', [newEntry]);

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error('Error creating canvasing entry:', error);
    return NextResponse.json(
      { error: 'Failed to create canvasing entry' },
      { status: 500 }
    );
  }
}

async function handlePUT(request: NextRequest) {
  try {
    const formData = await request.formData();
    const id = formData.get('id') as string;
    const name = formData.get('name') as string;
    const contact_person = formData.get('contact_person') as string;
    const category = formData.get('category') as string;
    const sub_category = formData.get('sub_category') as string;
    const canvasser = formData.get('canvasser') as string;
    const visit_at = formData.get('visit_at') as string;
    const result_status = formData.get('result_status') as string;
    const notes = formData.get('notes') as string;
    const keepExistingImages = formData.get('keepExistingImages') === 'true';
    
    // Handle multiple new files
    const files: File[] = [];
    let fileIndex = 0;
    while (formData.has(`file_${fileIndex}`)) {
      const file = formData.get(`file_${fileIndex}`) as File;
      if (file) files.push(file);
      fileIndex++;
    }

    const invalid = badCanvasser(canvasser);
    if (invalid) return invalid;

    // Get existing entry
    const entries = await getSheetData('canvasing_store', { skipCache: true });
    const entryIndex = entries.findIndex((item: any) => item.id === id);

    if (entryIndex === -1) {
      return NextResponse.json(
        { error: 'Entry not found' },
        { status: 404 }
      );
    }
    const denied = await forbiddenFor(request, entries[entryIndex].store);
    if (denied) return denied;

    const entry = entries[entryIndex];
    const rowIndex = entryIndex + 2;
    
    let image_url = entry.image_url || '';
    
    // Upload new files if present
    if (files.length > 0) {
      let imageUrls: string[] = [];
      
      // Keep existing images if requested
      if (keepExistingImages && image_url) {
        imageUrls = image_url.split(';').filter((url: string) => url.trim());
      }
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const fileName = `${id}_${imageUrls.length + i + 1}_${name.replace(/\s+/g, '_')}`;
        const fileBuffer = await file.arrayBuffer();
        const url = await uploadToGoogleDrive(
          Buffer.from(fileBuffer),
          fileName,
          file.type,
          'canvasing'
        );
        imageUrls.push(url);
      }
      
      image_url = imageUrls.join(';');
    }

    const now = new Date().toISOString();
    
    const updatedEntry = [
      id,
      entry.store, // Keep original store
      name,
      contact_person || '',
      category,
      sub_category,
      canvasser,
      visit_at,
      result_status,
      notes,
      image_url,
      entry.created_at, // Keep original created_at
      now, // Update update_at
    ];

    await updateSheetRow('canvasing_store', rowIndex, updatedEntry);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating canvasing entry:', error);
    return NextResponse.json(
      { error: 'Failed to update canvasing entry' },
      { status: 500 }
    );
  }
}

async function handleDELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'ID is required' },
        { status: 400 }
      );
    }

    // Get all entries
    const entries = await getSheetData('canvasing_store', { skipCache: true });
    const entryIndex = entries.findIndex((item: any) => item.id === id);

    if (entryIndex === -1) {
      return NextResponse.json(
        { error: 'Entry not found' },
        { status: 404 }
      );
    }
    const denied = await forbiddenFor(request, entries[entryIndex].store);
    if (denied) return denied;

    const rowIndex = entryIndex + 2;
    await deleteSheetRows('canvasing_store', [rowIndex]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting canvasing entry:', error);
    return NextResponse.json(
      { error: 'Failed to delete canvasing entry' },
      { status: 500 }
    );
  }
}

export const GET = timed("GET /api/canvasing", handleGET);
export const POST = timed("POST /api/canvasing", handlePOST);
export const PUT = timed("PUT /api/canvasing", handlePUT);
export const DELETE = timed("DELETE /api/canvasing", handleDELETE);
