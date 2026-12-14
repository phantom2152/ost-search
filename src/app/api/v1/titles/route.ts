import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { fetchOpenSubtitlesJson, normalizeTitles } from "@/lib/opensubtitles";
import { apiError } from "@/lib/http";

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;

  const params = request.nextUrl.searchParams;
  const query = params.get("query")?.trim().toLowerCase();
  if (!query || query.length < 3) {
    return apiError(400, "bad_request", "Query must contain at least 3 characters");
  }

  const upstreamParams: Record<string, string> = { query };
  const type = params.get("type")?.trim().toLowerCase();
  if (type) {
    if (!["movie", "tvshow", "episode"].includes(type)) {
      return apiError(400, "bad_request", "Type must be movie, tvshow, or episode");
    }
    upstreamParams.type = type;
  }

  const queryMatch = params.get("query_match")?.trim().toLowerCase();
  if (queryMatch) {
    if (!["start", "word", "exact"].includes(queryMatch)) {
      return apiError(400, "bad_request", "query_match must be start, word, or exact");
    }
    upstreamParams.query_match = queryMatch;
  }

  const fullSearch = params.get("full_search");
  if (fullSearch !== null) {
    if (fullSearch !== "true" && fullSearch !== "false") {
      return apiError(400, "bad_request", "full_search must be true or false");
    }
    upstreamParams.full_search = fullSearch;
  }

  const year = params.get("year");
  if (year !== null) {
    if (!/^\d{4}$/.test(year)) {
      return apiError(400, "bad_request", "Year must be a four-digit year");
    }
    upstreamParams.year = year;
  }

  const result = await fetchOpenSubtitlesJson("/features", {
    params: upstreamParams,
  });
  if ("error" in result) return result.error;

  const titles = normalizeTitles(result.data);
  if (!titles) {
    return apiError(502, "upstream_failure", "OpenSubtitles returned an invalid response");
  }

  return Response.json({ titles });
}
