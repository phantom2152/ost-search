"use client";

import { downloadZip } from "client-zip";
import { useRef, useState } from "react";
import { useStoredState } from "@/hooks/use-stored-state";
import { ApiError, fetchSubtitleFile, goToLogin, type Quota } from "@/lib/api-client";
import { withSubtitleExtension } from "@/lib/file-name";

export type FileRef = { downloadFileId: number; fileName: string };

const NO_QUOTA: Quota = {};

function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uniqueName(file: FileRef, used: Set<string>): string {
  const safe = withSubtitleExtension(file.fileName.replace(/[\\/\u0000-\u001f]/g, "_"));
  const name = used.has(safe.toLowerCase()) ? `${file.downloadFileId}-${safe}` : safe;
  used.add(name.toLowerCase());
  return name;
}

/** Downloads run one at a time, only on request, and are never retried. */
export function useDownloads() {
  const [quota, setQuota] = useStoredState("ost.quota", NO_QUOTA);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const running = useRef(false);

  function remember(next?: Quota) {
    if (next) setQuota((current) => ({ ...current, ...next }));
  }

  async function download(files: FileRef[]) {
    if (running.current || files.length === 0) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    setProgress({ done: 0, total: files.length });

    const fetched: Array<{ file: FileRef; blob: Blob }> = [];
    let failure = "";
    let expired = false;

    for (const file of files) {
      try {
        const result = await fetchSubtitleFile(file.downloadFileId);
        remember(result.quota);
        fetched.push({ file, blob: result.blob });
        setProgress({ done: fetched.length, total: files.length });
        if (result.quota?.remaining === 0) {
          if (fetched.length < files.length) failure = "Download quota used up";
          break;
        }
      } catch (error) {
        const apiError = error instanceof ApiError ? error : undefined;
        remember(apiError?.quota);
        failure = `${file.fileName}: ${error instanceof Error ? error.message : "download failed"}`;
        if (apiError?.status === 401) expired = true;
        if (expired || apiError?.code === "quota_exhausted") break;
      }
    }

    try {
      if (files.length === 1 && fetched.length === 1) {
        save(fetched[0].blob, withSubtitleExtension(fetched[0].file.fileName));
      } else if (fetched.length > 0) {
        const used = new Set<string>();
        const entries = fetched.map(({ file, blob }) => ({
          name: uniqueName(file, used),
          input: blob,
        }));
        save(await downloadZip(entries).blob(), "subtitles.zip");
      }
      const missed = files.length - fetched.length;
      if (missed > 0) {
        setMessage(`Saved ${fetched.length} of ${files.length}. ${failure}`);
      }
    } catch {
      setMessage("Could not create the zip file");
    } finally {
      running.current = false;
      setBusy(false);
    }

    if (expired) goToLogin();
  }

  return { quota, busy, message, progress, download };
}
