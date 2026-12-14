import type { NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { withSubtitleExtension } from "@/lib/file-name";
import { apiError } from "@/lib/http";
import {
  fetchOpenSubtitlesJson,
  isRecord,
  numberValue,
  quotaHeaders,
  stringValue,
  upstreamError,
} from "@/lib/opensubtitles";

type RouteContext = {
  params: Promise<{ fileId: string }>;
};

function safeFileName(fileName: string, fileId: number): string {
  const safe = fileName
    .replace(/[\r\n"]/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 180);
  return withSubtitleExtension(safe || `subtitle-${fileId}`);
}

function validDownloadUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      (url.hostname === "opensubtitles.com" || url.hostname.endsWith(".opensubtitles.com"))
    ) {
      return url;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const authError = requireAuth(request);
  if (authError) return authError;

  const { fileId: rawFileId } = await context.params;
  if (!/^[1-9]\d*$/.test(rawFileId) || !Number.isSafeInteger(Number(rawFileId))) {
    return apiError(400, "bad_request", "File ID must be a positive integer");
  }
  const fileId = Number(rawFileId);

  const result = await fetchOpenSubtitlesJson("/download", {
    method: "POST",
    body: { file_id: fileId },
  });
  if ("error" in result) return result.error;

  if (!isRecord(result.data)) {
    return apiError(502, "upstream_failure", "OpenSubtitles returned an invalid response");
  }

  const link = stringValue(result.data.link);
  const fileName = stringValue(result.data.file_name);
  const remaining = numberValue(result.data.remaining);
  const resetTime = stringValue(result.data.reset_time_utc) ?? stringValue(result.data.reset_time);
  const quota = quotaHeaders(result.data);
  if (!link || !fileName || remaining === undefined || !resetTime) {
    return apiError(
      502,
      "upstream_failure",
      "OpenSubtitles returned an invalid response",
      quota,
    );
  }

  const downloadUrl = validDownloadUrl(link);
  if (!downloadUrl) {
    return apiError(502, "upstream_failure", "OpenSubtitles returned an invalid download URL", quota);
  }

  let fileResponse: Response;
  try {
    fileResponse = await fetch(downloadUrl, { cache: "no-store" });
  } catch {
    return apiError(502, "upstream_failure", "Subtitle download failed", quota);
  }
  if (!fileResponse.ok) return upstreamError(fileResponse, quota);
  if (!fileResponse.body) {
    return apiError(502, "upstream_failure", "Subtitle download was empty", quota);
  }

  const headers = new Headers(quota);
  headers.set(
    "Content-Type",
    fileResponse.headers.get("content-type") ?? "application/octet-stream",
  );
  headers.set(
    "Content-Disposition",
    `attachment; filename="${safeFileName(fileName, fileId)}"`,
  );

  return new Response(fileResponse.body, { status: 200, headers });
}
