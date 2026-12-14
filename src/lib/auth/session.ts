import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "@/lib/env";

export const SESSION_COOKIE = "ost_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days, in seconds

function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

// The key depends on the password, so changing the password ends all sessions.
function sign(payload: string): string {
  const key = createHmac("sha256", requireEnv("SESSION_SECRET"))
    .update(requireEnv("APP_PASSWORD"))
    .digest();
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function isValidPassword(candidate: string): boolean {
  return safeEqual(candidate, requireEnv("APP_PASSWORD"));
}

export function createSessionToken(): string {
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_MAX_AGE);
  return `${expires}.${sign(expires)}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!expires || !signature || rest.length > 0) return false;
  if (!safeEqual(signature, sign(expires))) return false;
  return Number(expires) > Date.now() / 1000;
}
