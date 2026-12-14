import { NextResponse, type NextRequest } from "next/server";
import {
  createSessionToken,
  isValidPassword,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
} from "@/lib/auth/session";
import { apiError } from "@/lib/http";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
} as const;

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const password = (body as { password?: unknown } | null)?.password;

  if (typeof password !== "string" || !password) {
    return apiError(400, "bad_request", "Password is required");
  }
  if (!isValidPassword(password)) {
    return apiError(401, "unauthorized", "Wrong password");
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSessionToken(), {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
