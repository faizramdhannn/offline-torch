import { timed } from "@/lib/cpuStats";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

async function handlePOST() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}

export const POST = timed("POST /api/auth/logout", handlePOST);
