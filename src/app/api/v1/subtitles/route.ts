import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { apiError } from "@/lib/http";
import { fetchOpenSubtitlesJson, normalizeSubtitles } from "@/lib/opensubtitles";

function parseInteger(value: string | null, minimum: number): number | undefined | null {
  if (value === null) return undefined;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum ? parsed : null;
}

function parseExternalId(value: string | undefined): string | undefined | null {
  if (value === undefined) return undefined;
  const normalized = value.replace(/^tt/i, "");
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed > 0 ? String(parsed) : null;
}

export async function GET(request: NextRequest) {
  const authError = requireAuth(request);
  if (authError) return authError;

  const params = request.nextUrl.searchParams;
  const queryParam = params.get("query");
  const moviehashParam = params.get("moviehash");
  const query = queryParam?.trim().toLowerCase();
  const moviehash = moviehashParam?.trim().toLowerCase();
  const titleId = parseInteger(params.get("title_id"), 1);
  const imdbId = parseExternalId(params.get("imdb_id")?.trim());
  const tmdbId = parseExternalId(params.get("tmdb_id")?.trim());
  const parentImdbId = parseExternalId(params.get("parent_imdb_id")?.trim());
  const parentTmdbId = parseExternalId(params.get("parent_tmdb_id")?.trim());
  const season = parseInteger(params.get("season"), 0);
  const episode = parseInteger(params.get("episode"), 1);
  const page = parseInteger(params.get("page"), 1);

  if (titleId === null || season === null || episode === null || page === null) {
    return apiError(400, "bad_request", "Title ID, season, episode, and page must be valid integers");
  }
  if ((queryParam !== null && !query) || (moviehashParam !== null && !moviehash)) {
    return apiError(400, "bad_request", "Query and moviehash cannot be empty");
  }
  if ([imdbId, tmdbId, parentImdbId, parentTmdbId].includes(null)) {
    return apiError(400, "bad_request", "IMDb and TMDB IDs must be positive integers");
  }
  if (query && query.length < 3) {
    return apiError(400, "bad_request", "Query must contain at least 3 characters");
  }
  if (moviehash && !/^[a-f0-9]{16}$/.test(moviehash)) {
    return apiError(400, "bad_request", "moviehash must be 16 hexadecimal characters");
  }
  if ((season === undefined) !== (episode === undefined)) {
    return apiError(400, "bad_request", "Season and episode must be provided together");
  }
  if ((parentImdbId || parentTmdbId) && season === undefined) {
    return apiError(400, "bad_request", "Parent IDs require both season and episode");
  }
  if (
    !query &&
    !moviehash &&
    titleId === undefined &&
    !imdbId &&
    !tmdbId &&
    !parentImdbId &&
    !parentTmdbId
  ) {
    return apiError(400, "bad_request", "Provide a query, moviehash, or title ID");
  }

  const languagesValue = params.get("languages");
  let languages: string | undefined;
  if (languagesValue !== null) {
    const languageCodes = languagesValue
      .split(",")
      .map((language) => language.trim().toLowerCase());
    if (
      languageCodes.length === 0 ||
      languageCodes.some((language) => !/^[a-z]{2,3}$/.test(language))
    ) {
      return apiError(400, "bad_request", "Languages must be comma-separated language codes");
    }
    languages = [...new Set(languageCodes)].sort().join(",");
  }

  const upstreamParams: Record<string, string> = {};
  if (query) upstreamParams.query = query;
  if (moviehash) upstreamParams.moviehash = moviehash;
  if (titleId !== undefined) {
    upstreamParams[season !== undefined ? "parent_feature_id" : "id"] = String(titleId);
  }
  if (imdbId) upstreamParams.imdb_id = String(Number(imdbId));
  if (tmdbId) upstreamParams.tmdb_id = String(Number(tmdbId));
  if (parentImdbId) upstreamParams.parent_imdb_id = String(Number(parentImdbId));
  if (parentTmdbId) upstreamParams.parent_tmdb_id = String(Number(parentTmdbId));
  if (languages) upstreamParams.languages = languages;
  if (season !== undefined) upstreamParams.season_number = String(season);
  if (episode !== undefined) upstreamParams.episode_number = String(episode);
  if (page !== undefined) upstreamParams.page = String(page);

  const result = await fetchOpenSubtitlesJson("/subtitles", {
    params: upstreamParams,
  });
  if ("error" in result) return result.error;

  const normalized = normalizeSubtitles(result.data);
  if (!normalized) {
    return apiError(502, "upstream_failure", "OpenSubtitles returned an invalid response");
  }

  return Response.json(normalized);
}
