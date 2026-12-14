"use client";

import { downloadZip } from "client-zip";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { movieHash } from "@/lib/movie-hash";

type Title = {
  id: string;
  type: string;
  title: string;
  year?: number;
};

type DownloadFile = {
  downloadFileId: number;
  fileName: string;
  release?: string;
  language?: string;
  downloadCount?: number;
  moviehashMatch?: boolean;
  trusted?: boolean;
  hearingImpaired?: boolean;
  aiTranslated?: boolean;
  machineTranslated?: boolean;
};

type Subtitle = Omit<DownloadFile, "downloadFileId" | "fileName"> & {
  id: string;
  files: Array<{ downloadFileId: number; fileName: string }>;
};

type Pagination = {
  page: number;
  perPage: number;
  totalCount: number;
  totalPages: number;
};

type SelectedFile = DownloadFile & { downloadFileId: number; fileName: string };
type Quota = { remaining?: number; reset?: string };
type SortField = "release" | "language" | "downloadCount";
type SortDirection = "asc" | "desc";

const LANGUAGE_STORAGE_KEY = "ost-search.languages.v1";
const SELECTION_STORAGE_KEY = "ost-search.selection.v1";
const QUOTA_STORAGE_KEY = "ost-search.quota.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTitle(value: unknown): value is Title {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.type === "string" &&
    typeof value.title === "string" &&
    (value.year === undefined || typeof value.year === "number")
  );
}

function isSubtitle(value: unknown): value is Subtitle {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    Array.isArray(value.files) &&
    value.files.every(
      (file) =>
        isRecord(file) &&
        typeof file.downloadFileId === "number" &&
        typeof file.fileName === "string",
    )
  );
}

function isSelectedFile(value: unknown): value is SelectedFile {
  return (
    isRecord(value) &&
    typeof value.downloadFileId === "number" &&
    typeof value.fileName === "string" &&
    (value.release === undefined || typeof value.release === "string") &&
    (value.language === undefined || typeof value.language === "string")
  );
}

function isPagination(value: unknown): value is Pagination {
  return (
    isRecord(value) &&
    typeof value.page === "number" &&
    typeof value.perPage === "number" &&
    typeof value.totalCount === "number" &&
    typeof value.totalPages === "number"
  );
}

function isSortField(value: string): value is SortField {
  return value === "release" || value === "language" || value === "downloadCount";
}

function isQuota(value: unknown): value is Quota {
  return (
    isRecord(value) &&
    (value.remaining === undefined || typeof value.remaining === "number") &&
    (value.reset === undefined || typeof value.reset === "string")
  );
}

async function readApiError(response: Response): Promise<{ code?: string; message: string }> {
  try {
    const payload: unknown = await response.json();
    if (isRecord(payload) && isRecord(payload.error)) {
      return {
        code: typeof payload.error.code === "string" ? payload.error.code : undefined,
        message:
          typeof payload.error.message === "string"
            ? payload.error.message.toLowerCase()
            : `request failed (${response.status})`,
      };
    }
  } catch {
    return { message: `request failed (${response.status})` };
  }
  return { message: `request failed (${response.status})` };
}

function safeZipName(name: string, fileId: number): string {
  const baseName = name
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/[\u0000-\u001f]/g, "_");
  if (!baseName || /^\.+$/.test(baseName)) return `subtitle-${fileId}.srt`;
  return baseName;
}

function uniqueZipName(name: string, fileId: number, usedNames: Set<string>): string {
  const safeName = safeZipName(name, fileId);
  const dot = safeName.lastIndexOf(".");
  const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
  const extension = dot > 0 ? safeName.slice(dot) : "";
  let candidate = safeName;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${stem} (${suffix})${extension}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function fileLabel(file: Pick<DownloadFile, "downloadFileId" | "fileName">): string {
  return `${file.fileName} (file ${file.downloadFileId})`;
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function localResetTime(reset: string): string {
  const date = new Date(reset);
  return Number.isNaN(date.getTime()) ? reset : date.toLocaleString();
}

function subtitleToFiles(subtitle: Subtitle): DownloadFile[] {
  return subtitle.files.map((file) => ({
    ...file,
    release: subtitle.release,
    language: subtitle.language,
    downloadCount: subtitle.downloadCount,
    moviehashMatch: subtitle.moviehashMatch,
    trusted: subtitle.trusted,
    hearingImpaired: subtitle.hearingImpaired,
    aiTranslated: subtitle.aiTranslated,
    machineTranslated: subtitle.machineTranslated,
  }));
}

export function SubtitleSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [languages, setLanguages] = useState("");
  const [season, setSeason] = useState("");
  const [episode, setEpisode] = useState("");
  const [moviehash, setMoviehash] = useState("");
  const [videoName, setVideoName] = useState("");
  const [hashing, setHashing] = useState(false);
  const [titles, setTitles] = useState<Title[]>([]);
  const [titleId, setTitleId] = useState("");
  const [subtitles, setSubtitles] = useState<Subtitle[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [selected, setSelected] = useState<SelectedFile[]>([]);
  const [quota, setQuota] = useState<Quota>({});
  const [sortField, setSortField] = useState<SortField>("downloadCount");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [loadingTitles, setLoadingTitles] = useState(false);
  const [searching, setSearching] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<number | null>(null);
  const [zipRunning, setZipRunning] = useState(false);
  const [zipReport, setZipReport] = useState<{ added: number; failures: string[] } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const zipRunningRef = useRef(false);
  const directDownloadRef = useRef(false);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const savedLanguages = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedLanguages !== null) setLanguages(savedLanguages);

      const savedSelection = window.localStorage.getItem(SELECTION_STORAGE_KEY);
      if (savedSelection) {
        const parsed: unknown = JSON.parse(savedSelection);
        if (!Array.isArray(parsed) || !parsed.every(isSelectedFile)) {
          throw new Error("saved selection is invalid");
        }
        setSelected(parsed);
      }

      const savedQuota = window.localStorage.getItem(QUOTA_STORAGE_KEY);
      if (savedQuota) {
        const parsed: unknown = JSON.parse(savedQuota);
        if (!isQuota(parsed)) throw new Error("saved quota is invalid");
        setQuota(parsed);
      }
    } catch {
      setError("could not load saved preferences from this browser");
    } finally {
      setPreferencesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, languages);
      window.localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(selected));
      window.localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(quota));
    } catch {
      setError("could not save preferences in this browser");
    }
  }, [languages, preferencesLoaded, quota, selected]);

  const files = useMemo(() => {
    const allFiles = subtitles.flatMap(subtitleToFiles);
    return allFiles.sort((a, b) => {
      const hashOrder = Number(Boolean(b.moviehashMatch)) - Number(Boolean(a.moviehashMatch));
      if (hashOrder !== 0) return hashOrder;

      let comparison = 0;
      if (sortField === "downloadCount") {
        comparison = (a.downloadCount ?? -1) - (b.downloadCount ?? -1);
      } else {
        const left = sortField === "release" ? a.release ?? a.fileName : a.language ?? "";
        const right = sortField === "release" ? b.release ?? b.fileName : b.language ?? "";
        comparison = left.localeCompare(right);
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [sortDirection, sortField, subtitles]);

  function redirectToLogin() {
    router.replace("/login");
    router.refresh();
  }

  function rememberQuota(headers: Headers) {
    const remaining = headers.get("x-quota-remaining");
    const reset = headers.get("x-quota-reset");
    if (remaining === null && reset === null) return;

    setQuota((current) => ({
      remaining: remaining === null ? current.remaining : Number(remaining),
      reset: reset === null ? current.reset : reset,
    }));
  }

  async function findTitles() {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 3) {
      setError("enter at least 3 characters to find titles");
      return;
    }

    setError("");
    setLoadingTitles(true);
    try {
      const params = new URLSearchParams({ query: trimmedQuery });
      const response = await fetch(`/api/v1/titles?${params.toString()}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (!response.ok) {
        throw new Error((await readApiError(response)).message);
      }

      const payload: unknown = await response.json();
      if (
        !isRecord(payload) ||
        !Array.isArray(payload.titles) ||
        !payload.titles.every(isTitle)
      ) {
        throw new Error("the titles response was invalid");
      }
      setTitles(payload.titles);
      setTitleId("");
      if (payload.titles.length === 0) setError("no title matches found");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message.toLowerCase() : "title search failed");
    } finally {
      setLoadingTitles(false);
    }
  }

  async function searchSubtitles(page = 1) {
    if (zipRunningRef.current) return;
    const trimmedQuery = query.trim();
    if (trimmedQuery && trimmedQuery.length < 3) {
      setError("enter at least 3 characters, or clear the name and search by video hash");
      return;
    }
    if (!trimmedQuery && !moviehash && !titleId) {
      setError("enter a name or pick a video file first");
      return;
    }
    if (Boolean(season) !== Boolean(episode)) {
      setError("enter both season and episode");
      return;
    }

    const params = new URLSearchParams();
    if (trimmedQuery) params.set("query", trimmedQuery);
    if (moviehash) params.set("moviehash", moviehash);
    if (titleId) params.set("title_id", titleId);
    if (languages.trim()) params.set("languages", languages.trim());
    if (season) params.set("season", season);
    if (episode) params.set("episode", episode);
    params.set("page", String(page));

    setError("");
    setZipReport(null);
    setSearching(true);
    try {
      const response = await fetch(`/api/v1/subtitles?${params.toString()}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (!response.ok) {
        throw new Error((await readApiError(response)).message);
      }

      const payload: unknown = await response.json();
      if (
        !isRecord(payload) ||
        !Array.isArray(payload.subtitles) ||
        !payload.subtitles.every(isSubtitle) ||
        !isPagination(payload.pagination)
      ) {
        throw new Error("the subtitles response was invalid");
      }
      setSubtitles(payload.subtitles);
      setPagination(payload.pagination);
      setHasSearched(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message.toLowerCase() : "subtitle search failed");
    } finally {
      setSearching(false);
    }
  }

  async function handleVideoChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    setMoviehash("");
    setVideoName("");
    setError("");
    if (!file) return;

    setHashing(true);
    try {
      setMoviehash(await movieHash(file));
      setVideoName(file.name);
    } catch (caught) {
      input.value = "";
      setError(caught instanceof Error ? caught.message.toLowerCase() : "could not hash video");
    } finally {
      setHashing(false);
    }
  }

  function updateSelection(file: DownloadFile, checked: boolean) {
    const selection: SelectedFile = {
      ...file,
      release: file.release ?? file.fileName,
    };
    setSelected((current) => {
      if (checked) {
        return current.some((entry) => entry.downloadFileId === file.downloadFileId)
          ? current
          : [...current, selection];
      }
      return current.filter((entry) => entry.downloadFileId !== file.downloadFileId);
    });
  }

  async function downloadOne(file: DownloadFile) {
    if (directDownloadRef.current || zipRunningRef.current) return;
    directDownloadRef.current = true;
    setDownloadingFileId(file.downloadFileId);
    setError("");
    try {
      const response = await fetch(
        `/api/v1/subtitles/${file.downloadFileId}/download`,
        { method: "POST", cache: "no-store" },
      );
      rememberQuota(response.headers);
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (!response.ok) {
        throw new Error((await readApiError(response)).message);
      }
      const blob = await response.blob();
      saveBlob(blob, safeZipName(file.fileName, file.downloadFileId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message.toLowerCase() : "download failed");
    } finally {
      directDownloadRef.current = false;
      setDownloadingFileId(null);
    }
  }

  async function downloadSelection() {
    if (
      zipRunningRef.current ||
      directDownloadRef.current ||
      selected.length === 0
    ) {
      return;
    }
    zipRunningRef.current = true;
    setZipRunning(true);
    setError("");
    setZipReport(null);

    const selectedFiles = [...selected];
    const failures: string[] = [];
    const usedNames = new Set<string>();
    let added = 0;
    let expiredSession = false;

    const entries = (async function* () {
      for (let index = 0; index < selectedFiles.length; index += 1) {
        const file = selectedFiles[index];
        let response: Response;
        try {
          response = await fetch(
            `/api/v1/subtitles/${file.downloadFileId}/download`,
            { method: "POST", cache: "no-store" },
          );
        } catch {
          failures.push(`${fileLabel(file)}: network error`);
          continue;
        }

        rememberQuota(response.headers);
        if (response.status === 401) {
          expiredSession = true;
          failures.push(`${fileLabel(file)}: login required`);
          for (const pending of selectedFiles.slice(index + 1)) {
            failures.push(`${fileLabel(pending)}: not attempted (login required)`);
          }
          break;
        }
        if (!response.ok) {
          const apiError = await readApiError(response);
          failures.push(`${fileLabel(file)}: ${apiError.message}`);
          if (apiError.code === "quota_exhausted") {
            for (const pending of selectedFiles.slice(index + 1)) {
              failures.push(`${fileLabel(pending)}: not attempted (quota exhausted)`);
            }
            break;
          }
          continue;
        }

        let blob: Blob;
        try {
          blob = await response.blob();
        } catch {
          failures.push(`${fileLabel(file)}: could not read downloaded file`);
          continue;
        }
        added += 1;
        yield {
          name: uniqueZipName(file.fileName, file.downloadFileId, usedNames),
          input: blob,
        };
        const remaining = response.headers.get("x-quota-remaining");
        if (remaining !== null && Number(remaining) <= 0) {
          for (const pending of selectedFiles.slice(index + 1)) {
            failures.push(`${fileLabel(pending)}: not attempted (quota exhausted)`);
          }
          break;
        }
      }
    })();

    try {
      const archive = await downloadZip(entries).blob();
      if (added > 0) {
        saveBlob(archive, `ost-search-subtitles-${new Date().toISOString().slice(0, 10)}.zip`);
      }
      setZipReport({ added, failures });
      if (expiredSession) redirectToLogin();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message.toLowerCase() : "could not create zip");
    } finally {
      zipRunningRef.current = false;
      setZipRunning(false);
    }
  }

  function updateQuery(value: string) {
    setQuery(value);
    setTitles([]);
    setTitleId("");
  }

  function clearVideoFile() {
    setMoviehash("");
    setVideoName("");
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  return (
    <section className="space-y-8">
      {quota.remaining !== undefined && (
        <p className="text-sm text-muted" aria-live="polite">
          quota remaining: {quota.remaining}
          {quota.reset && <> · resets {localResetTime(quota.reset)}</>}
        </p>
      )}

      <form
        className="space-y-5 rounded-lg border border-border bg-surface p-4 sm:p-6"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void searchSubtitles();
        }}
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-2 lg:col-span-2">
            <label htmlFor="subtitle-query" className="block text-sm text-muted">
              movie or show name
            </label>
            <Input
              id="subtitle-query"
              prefix="$"
              value={query}
              onChange={(event) => updateQuery(event.currentTarget.value)}
              placeholder="enter a title"
              autoComplete="off"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => void findTitles()}
                disabled={loadingTitles || searching || zipRunning}
              >
                {loadingTitles ? "finding titles..." : "find matching titles"}
              </Button>
              {titles.length > 0 && (
                <label className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted">
                  <span className="shrink-0">narrow to title</span>
                  <select
                    value={titleId}
                    onChange={(event) => setTitleId(event.currentTarget.value)}
                    disabled={searching || zipRunning}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                  >
                    <option value="">any matching title</option>
                    {titles.map((title) => (
                      <option key={`${title.type}:${title.id}`} value={title.id}>
                        {title.title}
                        {title.year ? ` (${title.year})` : ""} · {title.type}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="subtitle-languages" className="block text-sm text-muted">
              languages (comma-separated)
            </label>
            <Input
              id="subtitle-languages"
              value={languages}
              onChange={(event) => setLanguages(event.currentTarget.value)}
              placeholder="en,fr"
              autoComplete="off"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <label htmlFor="subtitle-season" className="block text-sm text-muted">
                season
              </label>
              <Input
                id="subtitle-season"
                type="number"
                min="0"
                step="1"
                value={season}
                onChange={(event) => setSeason(event.currentTarget.value)}
                placeholder="optional"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="subtitle-episode" className="block text-sm text-muted">
                episode
              </label>
              <Input
                id="subtitle-episode"
                type="number"
                min="1"
                step="1"
                value={episode}
                onChange={(event) => setEpisode(event.currentTarget.value)}
                placeholder="optional"
              />
            </div>
          </div>

          <div className="space-y-2 lg:col-span-2">
            <label htmlFor="video-file" className="block text-sm text-muted">
              pick a video file (optional)
            </label>
            <input
              id="video-file"
              ref={videoInputRef}
              type="file"
              accept="video/*"
              onChange={(event) => void handleVideoChange(event)}
              disabled={hashing || zipRunning}
              className="block min-h-12 w-full rounded-lg border border-border bg-bg p-2 text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
            />
            <p className="text-xs text-muted">
              {hashing
                ? "calculating video hash..."
                : moviehash
                  ? `hash ready for ${videoName}; the video stays on this device`
                  : "the video is never uploaded"}
            </p>
            {moviehash && (
              <Button
                type="button"
                variant="secondary"
                onClick={clearVideoFile}
                disabled={zipRunning}
              >
                clear video file
              </Button>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={searching || hashing || zipRunning}
        >
          {searching ? "searching..." : "search subtitles"}
        </Button>
      </form>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
          <p className="text-sm text-muted">{selected.length} selected for zip</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelected([])}
              disabled={zipRunning}
            >
              clear selection
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => void downloadSelection()}
              disabled={zipRunning || downloadingFileId !== null}
            >
              {zipRunning ? "building zip..." : "download selected as zip"}
            </Button>
          </div>
        </div>
      )}

      {hasSearched && (
        <section className="space-y-4" aria-label="subtitle search results">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">results</h2>
              {pagination && (
                <p className="text-sm text-muted">
                  {pagination.totalCount} results · page {pagination.page} of{" "}
                  {pagination.totalPages}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="sort-results" className="text-sm text-muted">
                sort by
              </label>
              <select
                id="sort-results"
                value={sortField}
                onChange={(event) => {
                  if (isSortField(event.currentTarget.value)) {
                    setSortField(event.currentTarget.value);
                  }
                }}
                className="min-h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <option value="downloadCount">download count</option>
                <option value="release">release</option>
                <option value="language">language</option>
              </select>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"))
                }
                aria-label={`sort ${sortDirection === "asc" ? "descending" : "ascending"}`}
              >
                {sortDirection === "asc" ? "ascending" : "descending"}
              </Button>
            </div>
          </div>

          {zipReport && (
            <div
              role={zipReport.failures.length ? "alert" : "status"}
              className={`rounded-lg border p-3 text-sm ${
                zipReport.failures.length
                  ? "border-danger text-danger"
                  : "border-border text-muted"
              }`}
            >
              <p>
                {zipReport.added
                  ? `${zipReport.added} file${zipReport.added === 1 ? "" : "s"} added to zip`
                  : "no files were added to zip"}
              </p>
              {zipReport.failures.length > 0 && (
                <ul className="mt-2 list-inside list-disc">
                  {zipReport.failures.map((failure, index) => (
                    <li key={`${failure}:${index}`}>{failure}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {files.length === 0 ? (
            <p className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
              no downloadable subtitle files found
            </p>
          ) : (
            <div className="space-y-3">
              {files.map((file) => {
                const isSelected = selected.some(
                  (entry) => entry.downloadFileId === file.downloadFileId,
                );
                const flags = [
                  file.moviehashMatch && "hash match",
                  file.trusted && "trusted",
                  file.hearingImpaired && "hi",
                  file.aiTranslated && "ai translated",
                  file.machineTranslated && "machine translated",
                ].filter((flag): flag is string => Boolean(flag));

                return (
                  <article
                    key={file.downloadFileId}
                    className="flex flex-wrap items-start gap-3 rounded-lg border border-border bg-surface p-4"
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(event) => updateSelection(file, event.currentTarget.checked)}
                      disabled={zipRunning || downloadingFileId !== null}
                      aria-label={`select ${file.fileName} (file ${file.downloadFileId})`}
                      className="mt-1 h-4 w-4 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <h3 className="break-words font-semibold">
                        {file.release || file.fileName}
                      </h3>
                      <p className="text-sm text-muted">
                        {file.language || "unknown language"} ·{" "}
                        {file.downloadCount === undefined
                          ? "download count unavailable"
                          : `${file.downloadCount} downloads`}
                      </p>
                      {flags.length > 0 && (
                        <ul className="flex flex-wrap gap-2">
                          {flags.map((flag) => (
                            <li
                              key={flag}
                              className={`rounded-lg border px-2 py-1 text-xs ${
                                flag === "hash match"
                                  ? "border-accent text-accent"
                                  : "border-border text-muted"
                              }`}
                            >
                              {flag}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="break-all text-xs text-muted">{file.fileName}</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void downloadOne(file)}
                      disabled={
                        zipRunning ||
                        downloadingFileId !== null ||
                        searching ||
                        loadingTitles
                      }
                    >
                      {downloadingFileId === file.downloadFileId ? "downloading..." : "download"}
                    </Button>
                  </article>
                );
              })}
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => void searchSubtitles(pagination.page - 1)}
                disabled={pagination.page <= 1 || searching || zipRunning}
              >
                previous page
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void searchSubtitles(pagination.page + 1)}
                disabled={
                  pagination.page >= pagination.totalPages || searching || zipRunning
                }
              >
                next page
              </Button>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
