import { apiError } from "@/lib/http";

const API_BASE_URL = "https://api.opensubtitles.com/api/v1";

type JsonResult =
  | { data: unknown }
  | { error: Response };

type NormalizedTitle = {
  id: string;
  type: string;
  title: string;
  year?: number;
  imdbId?: string;
  tmdbId?: string;
};

type NormalizedSubtitle = {
  id: string;
  language?: string;
  release?: string;
  downloadCount?: number;
  moviehashMatch?: boolean;
  trusted?: boolean;
  hearingImpaired?: boolean;
  aiTranslated?: boolean;
  machineTranslated?: boolean;
  feature?: {
    title?: string;
    year?: number;
    season?: number;
    episode?: number;
    imdbId?: string;
    tmdbId?: string;
    parentImdbId?: string;
  };
  files: Array<{ downloadFileId: number; fileName: string }>;
};

type NormalizedSubtitlesResponse = {
  subtitles: NormalizedSubtitle[];
  pagination: {
    page: number;
    perPage: number;
    totalCount: number;
    totalPages: number;
  };
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function stringValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

export function numberValue(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function quotaHeaders(payload: unknown): Headers {
  const headers = new Headers();
  if (!isRecord(payload)) return headers;

  const remaining = numberValue(payload.remaining);
  const reset = stringValue(payload.reset_time_utc) ?? stringValue(payload.reset_time);

  if (remaining !== undefined) {
    headers.set("X-Quota-Remaining", String(remaining));
  }
  if (reset) headers.set("X-Quota-Reset", reset);

  return headers;
}

async function readErrorPayload(response: Response): Promise<unknown> {
  try {
    const body = await response.text();
    if (!body) return null;
    try {
      return JSON.parse(body) as unknown;
    } catch {
      return body;
    }
  } catch {
    return null;
  }
}

function upstreamMessage(payload: unknown): string | undefined {
  if (typeof payload === "string") return payload;
  if (!isRecord(payload)) return undefined;
  return (
    stringValue(payload.message) ??
    stringValue(payload.error) ??
    stringValue(payload.error_description)
  );
}

function isInvalidFileId(message: string): boolean {
  return /invalid\s+(?:subtitle\s+)?file[\s_-]*id\b/i.test(message);
}

function isQuotaFailure(payload: unknown, message: string): boolean {
  const remaining = isRecord(payload) ? numberValue(payload.remaining) : undefined;
  if (remaining !== undefined && remaining <= 0) return true;

  const normalized = message.toLowerCase().replace(/[_-]+/g, " ");
  const mentionsQuota = /\bquota\b/.test(normalized);
  const describesExhaustion = /\b(exhausted|exceeded|reached|maximum|limit|renewed?)\b/.test(
    normalized,
  );
  const mentionsDownloadLimit =
    /\bdownloads?\b.{0,40}\b(limit|maximum|quota)\b/.test(normalized) ||
    /\b(limit|maximum|quota)\b.{0,40}\bdownloads?\b/.test(normalized);
  return (
    (mentionsQuota && describesExhaustion) ||
    mentionsDownloadLimit ||
    /\bmaximum.{0,30}downloads?\b/.test(normalized)
  );
}

function redactApiKey(message: string): string {
  const apiKey = process.env.OPENSUBTITLES_API_KEY;
  return apiKey ? message.replaceAll(apiKey, "[redacted]") : message;
}

export async function upstreamError(
  response: Response,
  extraHeaders?: HeadersInit,
): Promise<Response> {
  const payload = await readErrorPayload(response);
  const message =
    upstreamMessage(payload) ??
    (payload === null
      ? "No upstream error message"
      : JSON.stringify(payload) ?? "Unrecognized upstream error");
  const headers = new Headers(extraHeaders);
  quotaHeaders(payload).forEach((value, name) => headers.set(name, value));

  if (isInvalidFileId(message)) {
    return apiError(400, "invalid_file_id", "OpenSubtitles file ID is invalid", headers);
  }
  if (isQuotaFailure(payload, message)) {
    return apiError(429, "quota_exhausted", "OpenSubtitles download quota exhausted", headers);
  }
  if (response.status === 429) {
    return apiError(429, "rate_limited", "OpenSubtitles rate limit exceeded", headers);
  }
  if (response.status === 400 || response.status === 422) {
    return apiError(400, "bad_request", "OpenSubtitles rejected the request", headers);
  }

  console.error("Unrecognized OpenSubtitles error", {
    status: response.status,
    message: redactApiKey(message).slice(0, 1000),
  });
  return apiError(502, "upstream_failure", "OpenSubtitles request failed", headers);
}

export async function fetchOpenSubtitlesJson(
  path: string,
  options: {
    params?: Record<string, string>;
    method?: "GET" | "POST";
    body?: Record<string, number>;
  } = {},
): Promise<JsonResult> {
  const apiKey = process.env.OPENSUBTITLES_API_KEY;
  const appName = process.env.OPENSUBTITLES_APP_NAME;
  if (!apiKey || !appName) {
    return {
      error: apiError(
        500,
        "configuration_error",
        "OpenSubtitles API is not configured",
      ),
    };
  }

  const url = new URL(`${API_BASE_URL}${path}`);
  const params = new URLSearchParams(options.params);
  params.sort();
  url.search = params.toString();

  const headers = new Headers({
    Accept: "application/json",
    "Api-Key": apiKey,
    "User-Agent": `${appName} v1.0.0`,
  });
  const request: RequestInit = {
    method: options.method ?? "GET",
    headers,
    cache: "no-store",
  };
  if (options.body) {
    headers.set("Content-Type", "application/json");
    request.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, request);
  } catch {
    return {
      error: apiError(502, "upstream_failure", "OpenSubtitles request failed"),
    };
  }

  if (!response.ok) return { error: await upstreamError(response) };

  try {
    return { data: await response.json() };
  } catch {
    return {
      error: apiError(502, "upstream_failure", "OpenSubtitles returned an invalid response"),
    };
  }
}

export function normalizeTitles(payload: unknown): NormalizedTitle[] | null {
  const root = isRecord(payload) ? payload : undefined;
  const data = root && "data" in root ? root.data : payload;
  const candidates: Array<{ value: unknown; type?: string }> = [];
  let recognized = false;

  const addGroup = (group: unknown, type: string) => {
    if (Array.isArray(group)) {
      recognized = true;
      for (const value of group) candidates.push({ value, type });
    } else if (isRecord(group)) {
      recognized = true;
      candidates.push({ value: group, type });
    } else if (group === null) {
      recognized = true;
    }
  };

  if (Array.isArray(data)) {
    recognized = true;
    for (const value of data) candidates.push({ value });
  } else if (isRecord(data)) {
    if ("movie" in data || "tv" in data || "episode" in data) {
      addGroup(data.movie, "movie");
      addGroup(data.tv, "tvshow");
      addGroup(data.episode, "episode");
    } else if ("id" in data || "attributes" in data) {
      recognized = true;
      candidates.push({ value: data });
    }
  }

  if (!recognized) return null;

  const titles: NormalizedTitle[] = [];
  for (const { value, type: groupType } of candidates) {
    if (!isRecord(value)) return null;
    const attributes = isRecord(value.attributes) ? value.attributes : value;
    const id =
      stringValue(attributes.feature_id) ??
      stringValue(value.id) ??
      stringValue(attributes.id);
    const title =
      stringValue(attributes.title) ??
      stringValue(attributes.movie_name) ??
      stringValue(attributes.original_title);
    if (!id || !title) return null;

    const rawType =
      groupType ??
      stringValue(attributes.feature_type) ??
      stringValue(value.type) ??
      "unknown";
    const normalizedType = rawType.toLowerCase().replaceAll(" ", "");
    const type =
      normalizedType === "tv" || normalizedType === "tvshow"
        ? "tvshow"
        : normalizedType;

    const result: {
      id: string;
      type: string;
      title: string;
      year?: number;
      imdbId?: string;
      tmdbId?: string;
    } = { id, type, title };
    const year = numberValue(attributes.year);
    const imdbId = stringValue(attributes.imdb_id);
    const tmdbId = stringValue(attributes.tmdb_id);
    if (year !== undefined) result.year = year;
    if (imdbId) result.imdbId = imdbId;
    if (tmdbId) result.tmdbId = tmdbId;
    titles.push(result);
  }

  return titles;
}

export function normalizeSubtitles(
  payload: unknown,
): NormalizedSubtitlesResponse | null {
  if (!isRecord(payload) || !Array.isArray(payload.data)) return null;

  const subtitles: NormalizedSubtitle[] = [];
  for (const entry of payload.data) {
    if (!isRecord(entry)) return null;
    const attributes = isRecord(entry.attributes) ? entry.attributes : undefined;
    if (!attributes) return null;
    const id = stringValue(entry.id) ?? stringValue(attributes.subtitle_id);
    if (!id) return null;

    const subtitle: NormalizedSubtitle = { id, files: [] };

    const language = stringValue(attributes.language);
    const release = stringValue(attributes.release);
    const downloadCount = numberValue(attributes.download_count);
    if (language) subtitle.language = language;
    if (release) subtitle.release = release;
    if (downloadCount !== undefined) subtitle.downloadCount = downloadCount;
    if (typeof attributes.moviehash_match === "boolean") {
      subtitle.moviehashMatch = attributes.moviehash_match;
    }
    if (typeof attributes.from_trusted === "boolean") {
      subtitle.trusted = attributes.from_trusted;
    }
    if (typeof attributes.hearing_impaired === "boolean") {
      subtitle.hearingImpaired = attributes.hearing_impaired;
    }
    if (typeof attributes.ai_translated === "boolean") {
      subtitle.aiTranslated = attributes.ai_translated;
    }
    if (typeof attributes.machine_translated === "boolean") {
      subtitle.machineTranslated = attributes.machine_translated;
    }

    if (isRecord(attributes.feature_details)) {
      const details: NonNullable<typeof subtitle.feature> = {};
      const title =
        stringValue(attributes.feature_details.title) ??
        stringValue(attributes.feature_details.movie_name);
      const year = numberValue(attributes.feature_details.year);
      const season = numberValue(attributes.feature_details.season_number);
      const episode = numberValue(attributes.feature_details.episode_number);
      const imdbId = stringValue(attributes.feature_details.imdb_id);
      const tmdbId = stringValue(attributes.feature_details.tmdb_id);
      if (title) details.title = title;
      if (year !== undefined) details.year = year;
      if (season !== undefined) details.season = season;
      if (episode !== undefined) details.episode = episode;
      if (imdbId) details.imdbId = imdbId;
      if (tmdbId) details.tmdbId = tmdbId;
      const parentImdbId = stringValue(attributes.feature_details.parent_imdb_id);
      if (parentImdbId) details.parentImdbId = parentImdbId;
      if (Object.keys(details).length) subtitle.feature = details;
    }

    if (Array.isArray(attributes.files)) {
      for (const file of attributes.files) {
        if (!isRecord(file)) return null;
        const downloadFileId = numberValue(file.file_id);
        if (!downloadFileId || !Number.isSafeInteger(downloadFileId)) continue;
        const fileName = stringValue(file.file_name) ?? `subtitle-${downloadFileId}.srt`;
        subtitle.files.push({ downloadFileId, fileName });
      }
    }
    subtitles.push(subtitle);
  }

  const page = numberValue(payload.page);
  const perPage = numberValue(payload.per_page);
  const totalCount = numberValue(payload.total_count);
  const totalPages = numberValue(payload.total_pages);
  if (
    page === undefined ||
    perPage === undefined ||
    totalCount === undefined ||
    totalPages === undefined
  ) {
    return null;
  }

  return {
    subtitles,
    pagination: { page, perPage, totalCount, totalPages },
  };
}
