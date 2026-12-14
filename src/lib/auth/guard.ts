import type { NextRequest } from "next/server";
import { apiError } from "@/lib/http";
import { isValidPassword, SESSION_COOKIE, verifySessionToken } from "./session";

/** Returns an error response if the request is not authorized, otherwise null. */
export function requireAuth(request: NextRequest): Response | null {
  const header = request.headers.get("authorization");

  // An Authorization header takes priority; it never falls back to the cookie.
  const authorized =
    header !== null
      ? header.startsWith("Bearer ") && isValidPassword(header.slice(7))
      : verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  return authorized ? null : apiError(401, "unauthorized", "Authentication required");
}
