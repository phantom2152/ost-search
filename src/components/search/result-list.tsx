import { Button } from "@/components/ui/button";
import type { FileRef } from "@/hooks/use-downloads";
import type { Subtitle } from "@/lib/api-client";

type ResultListProps = {
  subtitles: Subtitle[];
  selected: FileRef[];
  busy: boolean;
  onToggle: (file: FileRef) => void;
  onDownload: (file: FileRef) => void;
};

export function ResultList({
  subtitles,
  selected,
  busy,
  onToggle,
  onDownload,
}: ResultListProps) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
      {subtitles.flatMap((subtitle) =>
        subtitle.files.map((file) => {
          const tags = [
            subtitle.moviehashMatch && "video match",
            subtitle.trusted && "trusted",
            subtitle.hearingImpaired && "HI",
            subtitle.aiTranslated && "AI",
            subtitle.machineTranslated && "machine",
          ].filter(Boolean);
          const { imdbId, tmdbId, parentImdbId } = subtitle.feature ?? {};

          return (
            <li key={`${subtitle.id}-${file.downloadFileId}`} className="flex gap-3 p-3">
              <input
                type="checkbox"
                aria-label={`Select ${file.fileName}`}
                checked={selected.some((item) => item.downloadFileId === file.downloadFileId)}
                onChange={() => onToggle(file)}
                className="mt-1 size-4 shrink-0 accent-accent"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-all text-sm">{subtitle.release || file.fileName}</p>
                <p className="text-xs text-muted">
                  {subtitle.language} · {subtitle.downloadCount ?? 0} downloads
                  {tags.length > 0 && <span className="text-accent"> · {tags.join(" · ")}</span>}
                </p>
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer">ids</summary>
                  <p className="break-all">{file.fileName}</p>
                  <p>
                    file {file.downloadFileId}
                    {imdbId && ` · imdb tt${imdbId.padStart(7, "0")}`}
                    {parentImdbId && ` · show imdb tt${parentImdbId.padStart(7, "0")}`}
                    {tmdbId && ` · tmdb ${tmdbId}`}
                  </p>
                </details>
              </div>
              <Button type="button" disabled={busy} onClick={() => onDownload(file)}>
                download
              </Button>
            </li>
          );
        }),
      )}
    </ul>
  );
}
