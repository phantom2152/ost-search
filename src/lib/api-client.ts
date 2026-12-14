/** Browser-side calls to our own API. */

export type Title = {
  id: string;
  type: string;
  title: string;
  year?: number;
  imdbId?: string;
  tmdbId?: string;
};

export type Subtitle = {
  id: string;
  language?: string;
  release?: string;
  downloadCount?: number;
  moviehashMatch?: boolean;
  trusted?: boolean;
  hearingImpaired?: boolean;
  aiTranslated?: boolean;
  machineTranslated?: boolean;
  feature?: { imdbId?: string; tmdbId?: string; parentImdbId?: string };
  files: Array<{ downloadFileId: number; fileName: string }>;
};

export type SearchResults = {
  subtitles: Subtitle[];
  pagination: { page: number; totalPages: number; totalCount: number };
};

export type Quota = { remaining?: number; reset?: string };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly quota?: Quota,
  ) {
    super(message);
  }
}

export function goToLogin() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears old session state
  window.location.assign("/login");
}

function readQuota(headers: Headers): Quota | undefined {
  const remaining = headers.get("x-quota-remaining");
  const reset = headers.get("x-quota-reset");
  if (remaining === null && reset === null) return undefined;
  return {
    remaining: remaining === null ? undefined : Number(remaining),
    reset: reset ?? undefined,
  };
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, { cache: "no-store", ...init });
  if (response.ok) return response;

  const body = await response.json().catch(() => null);
  throw new ApiError(
    body?.error?.message ?? `Request failed (${response.status})`,
    response.status,
    body?.error?.code,
    readQuota(response.headers),
  );
}

export async function searchSubtitles(params: URLSearchParams): Promise<SearchResults> {
  return (await request(`/api/v1/subtitles?${params}`)).json();
}

export async function findTitles(query: string): Promise<Title[]> {
  const response = await request(`/api/v1/titles?${new URLSearchParams({ query })}`);
  return (await response.json()).titles;
}

export async function fetchSubtitleFile(fileId: number) {
  const response = await request(`/api/v1/subtitles/${fileId}/download`, {
    method: "POST",
  });
  return { blob: await response.blob(), quota: readQuota(response.headers) };
}
