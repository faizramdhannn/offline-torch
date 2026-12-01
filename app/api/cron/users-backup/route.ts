import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { takeSnapshot } from "@/lib/usersBackup";

export const dynamic = "force-dynamic";

// Vercel Cron harian: snapshot user & role (disimpan 60 terakhir).
async function handleGET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = await takeSnapshot("harian (cron)", "cron");
  return NextResponse.json({ success: true, id });
}

export const GET = timed("GET /api/cron/users-backup", handleGET);
