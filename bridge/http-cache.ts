// Pure, injectable HTTP cache helpers: ETag + conditional GET + gzip JSON.
//
// Kept separate from server.ts so they can be exercised under `vitest` without
// needing the HTTP server or the Herdr socket — all functions are synchronous or return
// a plain Response, with no I/O.

import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

// Only compress if serialised body is at least this many bytes; below this the
// deflate overhead and header cost outweigh the savings.
const GZIP_MIN_BYTES = 256;

/**
 * Compute a strong ETag for the given response body string.
 * Uses sha256 — fast enough and deterministic across processes and restarts.
 * Returns a quoted ETag value as required by RFC 7232.
 */
export function computeEtag(body: string): string {
  return `"${createHash("sha256").update(body).digest("hex")}"`;
}

/**
 * Return true when the request's If-None-Match header equals the computed ETag,
 * meaning the client already holds the current representation.
 * Returns false for a null header (no previous ETag known to the client).
 */
export function notModified(ifNoneMatch: string | null, etag: string): boolean {
  return ifNoneMatch !== null && ifNoneMatch === etag;
}

/**
 * Build a JSON Response, gzip-compressing the body when the client signals gzip
 * support via Accept-Encoding and the serialised body is large enough to benefit.
 *
 * Behaviour:
 * - Always sets `content-type: application/json` and `cache-control: no-store`.
 * - When compressed: adds `content-encoding: gzip` and `vary: accept-encoding`.
 * - `extraHeaders` are merged in after the standard headers so callers can attach
 *   an ETag or other fields (e.g. `{ etag: '"abc"' }`).
 */
export function gzipJsonResponse(
  data: unknown,
  acceptEncoding: string | null,
  extraHeaders: Record<string, string> = {},
): Response {
  const body = JSON.stringify(data);
  const useGzip =
    acceptEncoding !== null &&
    acceptEncoding.includes("gzip") &&
    body.length >= GZIP_MIN_BYTES;

  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  };

  if (useGzip) {
    const compressed = gzipSync(Buffer.from(body, "utf8"));
    headers["content-encoding"] = "gzip";
    headers["vary"] = "accept-encoding";
    return new Response(compressed, { headers });
  }

  return new Response(body, { headers });
}
