"use client";

import { useState, type FormEvent } from "react";
import { ResultList } from "@/components/search/result-list";
import { EMPTY_OPTIONS, SearchOptions, type Options } from "@/components/search/search-options";
import { SelectionPopover } from "@/components/search/selection-popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDownloads, type FileRef } from "@/hooks/use-downloads";
import { useStoredState } from "@/hooks/use-stored-state";
import { ApiError, goToLogin, searchSubtitles, type SearchResults } from "@/lib/api-client";

const DEFAULT_LANGUAGES = "en";
const NO_SELECTION: FileRef[] = [];

function buildParams(query: string, languages: string, options: Options) {
  const { title, season, episode, moviehash } = options;
  const params = new URLSearchParams();

  // A chosen title is more precise than the typed name, so it replaces it.
  if (title) {
    params.set(title.type === "tvshow" ? "parent_title_id" : "title_id", title.id);
  } else if (query.trim()) {
    params.set("query", query.trim());
  }
  if (moviehash) params.set("moviehash", moviehash);
  if (languages.trim()) params.set("languages", languages.trim());
  if (season) params.set("season", season);
  if (episode) params.set("episode", episode);
  return params;
}

export function SubtitleSearch() {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState(EMPTY_OPTIONS);
  const [languages, setLanguages] = useStoredState("ost.languages", DEFAULT_LANGUAGES);
  const [selected, setSelected] = useStoredState("ost.selection", NO_SELECTION);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [lastSearch, setLastSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const { quota, busy, message, progress, download } = useDownloads();

  async function run(search: string, page: number) {
    setSearching(true);
    setError("");
    try {
      const params = new URLSearchParams(search);
      params.set("page", String(page));
      const found = await searchSubtitles(params);
      // Exact video matches first, then the most downloaded.
      found.subtitles.sort(
        (a, b) =>
          Number(b.moviehashMatch ?? false) - Number(a.moviehashMatch ?? false) ||
          (b.downloadCount ?? 0) - (a.downloadCount ?? 0),
      );
      setResults(found);
      setLastSearch(search);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) goToLogin();
      setResults(null);
      setError(caught instanceof Error ? caught.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!query.trim() && !options.moviehash && !options.title) {
      setError("Type a name, or pick a video file under options");
      return;
    }
    run(buildParams(query, languages, options).toString(), 1);
  }

  function changeQuery(value: string) {
    setQuery(value);
    // A title picked for the old name no longer applies.
    setOptions((current) => ({ ...current, title: null }));
  }

  function toggle(file: FileRef) {
    setSelected((current) =>
      current.some((item) => item.downloadFileId === file.downloadFileId)
        ? current.filter((item) => item.downloadFileId !== file.downloadFileId)
        : [...current, file],
    );
  }

  const pagination = results?.pagination;

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Subtitle search</h1>
      <search>
        <form onSubmit={submit} className="space-y-2">
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Input
                prefix="$"
                type="search"
                aria-label="Movie or show name"
                placeholder="movie or show name..."
                value={query}
                onChange={(event) => changeQuery(event.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" disabled={searching}>
              {searching ? "searching..." : "search ↵"}
            </Button>
          </div>
          <SearchOptions
            query={query}
            languages={languages}
            onLanguagesChange={(value) => setLanguages(() => value)}
            options={options}
            onChange={(patch) => setOptions((current) => ({ ...current, ...patch }))}
          />
        </form>
      </search>

      {(error || message) && (
        <p role="alert" className="text-sm text-danger">
          {error || message}
        </p>
      )}

      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        <p role="status">
          {searching ? "searching..." : pagination && `${pagination.totalCount} results`}
        </p>
        {quota.remaining !== undefined && (
          <p>
            {quota.remaining} downloads left
            {quota.reset && (
              <>
                {" · resets "}
                <time dateTime={quota.reset}>{new Date(quota.reset).toLocaleString()}</time>
              </>
            )}
          </p>
        )}
      </div>

      {results && results.subtitles.length === 0 && (
        <p className="text-sm text-muted">No subtitles found. Try changing the options.</p>
      )}

      {results && results.subtitles.length > 0 && (
        <ResultList
          subtitles={results.subtitles}
          selected={selected}
          busy={busy}
          onToggle={toggle}
          onDownload={(file) => download([file])}
        />
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm text-muted">
          <Button
            type="button"
            disabled={searching || pagination.page <= 1}
            onClick={() => run(lastSearch, pagination.page - 1)}
          >
            previous
          </Button>
          page {pagination.page} of {pagination.totalPages}
          <Button
            type="button"
            disabled={searching || pagination.page >= pagination.totalPages}
            onClick={() => run(lastSearch, pagination.page + 1)}
          >
            next
          </Button>
        </div>
      )}

      {selected.length > 0 && (
        <SelectionPopover
          files={selected}
          busy={busy}
          progress={progress}
          onRemove={toggle}
          onClear={() => setSelected(() => NO_SELECTION)}
          onDownload={() => download(selected)}
        />
      )}
    </div>
  );
}
