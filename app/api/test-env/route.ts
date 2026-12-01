import { timed } from "@/lib/cpuStats";
import { NextResponse } from 'next/server';

async function handleGET() {
  return NextResponse.json({
    hasGoogleCreds: !!process.env.GOOGLE_CREDENTIALS,
    googleCredsLength: process.env.GOOGLE_CREDENTIALS?.length || 0,
    spreadsheetStock: process.env.SPREADSHEET_STOCK || 'NOT SET',
    nodeEnv: process.env.NODE_ENV,
  });
}

export const GET = timed("GET /api/test-env", handleGET);
