import type { FileRef } from "@/hooks/use-downloads";
import type { Subtitle } from "@/lib/api-client";

type ResultListProps = {
  subtitles: Subtitle[];
  selected: FileRef[];
  busy: boolean;
  onToggle: (file: FileRef) => void;
  onDownload: (file: FileRef) => void;
};

const compact = new Intl.NumberFormat("en", { notation: "compact" });
const imdb = (id?: string) => id && `tt${id.padStart(7, "0")}`;
const action =
  "h-7 min-w-7 rounded border border-border px-2 text-xs hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50 pointer-coarse:h-11 pointer-coarse:min-w-11";

export function ResultList({
  subtitles,
  selected,
  busy,
  onToggle,
  onDownload,
}: ResultListProps) {
  return (
    <ul
      aria-label="Subtitle results"
      className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface"
    >
      {subtitles.flatMap((subtitle) =>
        subtitle.files.map((file) => {
          const id = `file-${file.downloadFileId}`;
          const name = subtitle.release || file.fileName;
          const tags = [
            subtitle.moviehashMatch && "video match",
            subtitle.trusted && "trusted",
            subtitle.hearingImpaired && "HI",
            subtitle.aiTranslated && "AI",
            subtitle.machineTranslated && "machine",
          ]
            .filter(Boolean)
            .join(" · ");
          const downloads = compact.format(subtitle.downloadCount ?? 0);
          const details = [
            ["file", file.fileName],
            ["file id", file.downloadFileId],
            ["imdb", imdb(subtitle.feature?.imdbId)],
            ["show imdb", imdb(subtitle.feature?.parentImdbId)],
            ["tmdb", subtitle.feature?.tmdbId],
          ].filter(([, value]) => value);

          return (
            <li
              key={`${subtitle.id}-${file.downloadFileId}`}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 px-3 py-1 hover:bg-fg/5 has-checked:bg-accent/10 sm:grid-cols-[auto_minmax(0,1fr)_auto_2.5rem_3.5rem_auto_auto]"
            >
              <input
                id={id}
                type="checkbox"
                checked={selected.some((item) => item.downloadFileId === file.downloadFileId)}
                onChange={() => onToggle(file)}
                className="size-4 accent-accent"
              />
              <label htmlFor={id} className="min-w-0 cursor-pointer py-1 text-sm">
                <span className="block break-all sm:truncate" title={name}>
                  {name}
                </span>
                <span className="block text-xs text-muted sm:hidden">
                  {[subtitle.language, `${downloads} downloads`, tags].filter(Boolean).join(" · ")}
                </span>
              </label>
              <span className="hidden text-xs text-accent sm:block">{tags}</span>
              <span className="hidden text-xs text-muted sm:block">{subtitle.language}</span>
              <span className="hidden text-right text-xs text-muted sm:block" title="downloads">
                {downloads}
                <span className="sr-only"> downloads</span>
              </span>

              <button type="button" popoverTarget={`${id}-info`} className={action}>
                ids
              </button>
              <div
                id={`${id}-info`}
                popover="auto"
                className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg border border-border bg-surface p-4 text-sm text-fg backdrop:bg-bg/70"
              >
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
                  {details.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted">{label}</dt>
                      <dd className="break-all">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => onDownload(file)}
                aria-label={`Download ${name}`}
                title="download"
                className={action}
              >
                ↓
              </button>
            </li>
          );
        }),
      )}
    </ul>
  );
}
