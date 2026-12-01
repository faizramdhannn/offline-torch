import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from 'next/server';
import { getStoreAddressList } from '@/lib/storeAddress';

async function handleGET(request: NextRequest) {
  try {
    const data = await getStoreAddressList();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching store addresses:', error);
    return NextResponse.json(
      { error: 'Failed to fetch store addresses' },
      { status: 500 }
    );
  }
}

export const GET = timed("GET /api/store-address", handleGET);
