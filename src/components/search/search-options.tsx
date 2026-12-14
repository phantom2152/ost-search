"use client";

import { useRef, useState, type ChangeEvent } from "react";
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
  const [titles, setTitles] = useState<Title[]>([]);
  const [status, setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  async function lookUpTitle() {
    const name = query.trim();
    if (name.length < 3) {
      setStatus("Type at least 3 characters above first");
      return;
    }
    setTitles([]);
    setStatus("Looking...");
    dialog.current?.showModal();
    try {
      const found = await findTitles(name);
      setTitles(found);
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
    <>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded py-1 text-xs text-muted focus-visible:outline-2 focus-visible:outline-accent">
          options · {summary}
        </summary>
        <div className="mt-1 flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
          <label className="w-40 space-y-1 text-xs text-muted">
            languages
            <Input
              value={languages}
              onChange={(event) => onLanguagesChange(event.target.value)}
              placeholder="en,es,pt-br"
            />
          </label>
          <label className="w-20 space-y-1 text-xs text-muted">
            season
            <Input
              type="number"
              min={0}
              value={options.season}
              onChange={(event) => onChange({ season: event.target.value })}
            />
          </label>
          <label className="w-20 space-y-1 text-xs text-muted">
            episode
            <Input
              type="number"
              min={1}
              value={options.episode}
              onChange={(event) => onChange({ episode: event.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs text-muted">
            match a video (never uploaded)
            <input
              type="file"
              accept="video/*,.mkv,.ts"
              onChange={pickVideo}
              className="block h-9 max-w-full file:mr-2 file:h-9 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:text-fg pointer-coarse:h-11 pointer-coarse:file:h-11"
            />
          </label>
          <Button type="button" onClick={lookUpTitle} aria-haspopup="dialog">
            find exact title
          </Button>
          {options.title && (
            <Button type="button" onClick={() => onChange({ title: null })}>
              clear title
            </Button>
          )}
          {status && titles.length === 0 && (
            <p role="status" className="w-full text-xs text-muted">
              {status}
            </p>
          )}
        </div>
      </details>

      <dialog
        ref={dialog}
        aria-labelledby="titles-heading"
        className="m-auto w-[min(40rem,calc(100%-2rem))] rounded-lg border border-border bg-surface text-fg backdrop:bg-bg/80"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border p-2 pl-4">
          <h2 id="titles-heading" className="text-sm font-semibold">
            matching titles
          </h2>
          <Button type="button" onClick={() => dialog.current?.close()}>
            close
          </Button>
        </div>
        {status && (
          <p role="status" className="p-4 text-sm text-muted">
            {status}
          </p>
        )}
        <ul className="max-h-[60vh] overflow-y-auto">
          {titles.map((title) => (
            <li key={title.id} className="border-b border-border last:border-0">
              <button
                type="button"
                aria-pressed={options.title?.id === title.id}
                onClick={() => {
                  onChange({ title });
                  dialog.current?.close();
                }}
                className="flex w-full flex-wrap justify-between gap-x-4 px-4 py-2 text-left text-sm hover:bg-fg/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-pressed:text-accent"
              >
                <span>
                  {title.title} {title.year ? `(${title.year})` : ""} · {title.type}
                </span>
                <span className="text-xs text-muted">{titleIds(title)}</span>
              </button>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
