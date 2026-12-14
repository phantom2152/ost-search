import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/guard";

export async function GET(request: NextRequest) {
  return requireAuth(request) ?? Response.json({ ok: true });
}
