import { Button } from "@/components/ui/button";
import type { FileRef } from "@/hooks/use-downloads";

type SelectionPopoverProps = {
  files: FileRef[];
  busy: boolean;
  progress: { done: number; total: number };
  onRemove: (file: FileRef) => void;
  onClear: () => void;
  onDownload: () => void;
};

/** A floating count that opens the selection. Escape or an outside click closes it. */
export function SelectionPopover({
  files,
  busy,
  progress,
  onRemove,
  onClear,
  onDownload,
}: SelectionPopoverProps) {
  return (
    <>
      <button
        type="button"
        popoverTarget="selection"
        aria-label={`${files.length} selected subtitles`}
        className="fixed right-4 bottom-4 size-12 rounded-full bg-accent text-sm font-bold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {busy ? `${progress.done}/${progress.total}` : files.length}
      </button>

      {/* No display classes here: they would override the closed popover's hiding. */}
      <div
        id="selection"
        popover="auto"
        aria-label="Selected subtitles"
        className="fixed inset-auto right-4 bottom-18 m-0 w-[min(28rem,calc(100%-2rem))] rounded-lg border border-accent/50 bg-surface text-fg"
      >
        <div className="flex items-center gap-2 border-b border-border p-2">
          <h2 className="mr-auto pl-1 text-sm">{files.length} selected</h2>
          <Button type="button" disabled={busy} onClick={onClear}>
            clear
          </Button>
          <Button type="button" variant="primary" disabled={busy} onClick={onDownload}>
            {files.length > 1 ? "download zip" : "download"}
          </Button>
        </div>
        {busy && (
          <progress
            aria-label="Download progress"
            value={progress.done}
            max={progress.total}
            className="block h-1 w-full accent-accent"
          />
        )}
        <ul className="max-h-[50vh] overflow-y-auto py-1">
          {files.map((file) => (
            <li key={file.downloadFileId} className="flex items-center gap-2 pr-1 pl-3">
              <span className="min-w-0 flex-1 truncate text-xs" title={file.fileName}>
                {file.fileName}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onRemove(file)}
                aria-label={`Remove ${file.fileName}`}
                className="size-7 shrink-0 rounded text-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50 pointer-coarse:size-11"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
