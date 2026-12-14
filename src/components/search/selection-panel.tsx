import { Button } from "@/components/ui/button";
import type { FileRef } from "@/hooks/use-downloads";

type SelectionPanelProps = {
  files: FileRef[];
  busy: boolean;
  onRemove: (file: FileRef) => void;
  onClear: () => void;
  onDownload: () => void;
};

export function SelectionPanel({
  files,
  busy,
  onRemove,
  onClear,
  onDownload,
}: SelectionPanelProps) {
  return (
    <section
      aria-label="Selected subtitles"
      className="sticky bottom-3 rounded-lg border border-accent bg-bg text-sm"
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <h2 className="mr-auto">{files.length} selected</h2>
        <Button type="button" disabled={busy} onClick={onClear}>
          clear all
        </Button>
        <Button type="button" variant="primary" disabled={busy} onClick={onDownload}>
          {busy ? "downloading..." : files.length > 1 ? "download zip" : "download"}
        </Button>
      </div>
      <ul className="max-h-40 overflow-y-auto">
        {files.map((file) => (
          <li key={file.downloadFileId} className="flex items-center gap-2 px-3">
            <span className="min-w-0 flex-1 truncate text-xs" title={file.fileName}>
              {file.fileName}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(file)}
              aria-label={`Remove ${file.fileName}`}
              className="size-8 shrink-0 text-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
