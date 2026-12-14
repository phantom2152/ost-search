"use client";

import { useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, findTitles, goToLogin, type Title } from "@/lib/api-client";
import { movieHash } from "@/lib/movie-hash";

export type Options = {
  season: string;
  episode: string;
  moviehash: string;
  title: Title | null;
};

export const EMPTY_OPTIONS: Options = {
  season: "",
  episode: "",
  moviehash: "",
  title: null,
};

type SearchOptionsProps = {
  query: string;
  languages: string;
  onLanguagesChange: (value: string) => void;
  options: Options;
  onChange: (patch: Partial<Options>) => void;
};

function titleIds(title: Title): string {
  return [
    title.imdbId && `imdb tt${title.imdbId.padStart(7, "0")}`,
    title.tmdbId && `tmdb ${title.tmdbId}`,
    `id ${title.id}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function SearchOptions({
  query,
  languages,
  onLanguagesChange,
  options,
  onChange,
}: SearchOptionsProps) {
  const [matches, setMatches] = useState<{ query: string; titles: Title[] } | null>(null);
  const [status, setStatus] = useState("");
  // Matches for an earlier name are hidden once the name changes.
  const titles = matches?.query === query.trim() ? matches.titles : null;

  async function lookUpTitle() {
    const name = query.trim();
    if (name.length < 3) {
      setStatus("Type at least 3 characters above first");
      return;
    }
    setStatus("Looking...");
    try {
      const found = await findTitles(name);
      setMatches({ query: name, titles: found });
      setStatus(found.length ? "" : "No matching titles");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) goToLogin();
      setStatus(error instanceof Error ? error.message : "Title lookup failed");
    }
  }

  async function pickVideo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    onChange({ moviehash: "" });
    if (!file) return;
    try {
      onChange({ moviehash: await movieHash(file) });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not read the video");
    }
  }

  const summary = [
    languages || "all languages",
    options.season && `season ${options.season}`,
    options.episode && `episode ${options.episode}`,
    options.moviehash && "video match",
    options.title && `${options.title.title}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <details className="rounded-lg border border-border">
      <summary className="cursor-pointer px-4 py-3 text-sm text-muted focus-visible:outline-2 focus-visible:outline-accent">
        options · {summary}
      </summary>
      <div className="space-y-4 border-t border-border p-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem]">
          <label className="space-y-1 text-muted">
            languages
            <Input
              value={languages}
              onChange={(event) => onLanguagesChange(event.target.value)}
              placeholder="en,es,pt-br"
            />
          </label>
          <label className="space-y-1 text-muted">
            season
            <Input
              type="number"
              min={0}
              value={options.season}
              onChange={(event) => onChange({ season: event.target.value })}
            />
          </label>
          <label className="space-y-1 text-muted">
            episode
            <Input
              type="number"
              min={1}
              value={options.episode}
              onChange={(event) => onChange({ episode: event.target.value })}
            />
          </label>
        </div>

        <label className="block space-y-1 text-muted">
          match a video file (it is never uploaded)
          <input
            type="file"
            accept="video/*,.mkv,.ts"
            onChange={pickVideo}
            className="block w-full file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-fg"
          />
        </label>

        <div className="space-y-2">
          <Button type="button" onClick={lookUpTitle}>
            find exact title
          </Button>
          {options.title && (
            <Button type="button" className="ml-2" onClick={() => onChange({ title: null })}>
              clear title
            </Button>
          )}
          {status && <p className="text-muted">{status}</p>}
          {titles && titles.length > 0 && (
            <ul className="max-h-64 overflow-y-auto rounded-lg border border-border">
              {titles.map((title) => {
                const active = options.title?.id === title.id;
                return (
                  <li key={title.id} className="border-b border-border last:border-0">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ title })}
                      className="flex w-full flex-wrap justify-between gap-2 px-3 py-2 text-left hover:bg-surface aria-pressed:text-accent"
                    >
                      <span>
                        {title.title} {title.year && `(${title.year})`} · {title.type}
                      </span>
                      <span className="text-muted">{titleIds(title)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}
