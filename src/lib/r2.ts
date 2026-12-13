import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { R2Bucket } from "@cloudflare/workers-types";
import { HttpError } from "./http";
export function bucket() {
  try {
    const { env } = getCloudflareContext();
    const storage = (env as { MEDIA?: R2Bucket }).MEDIA;
    if (storage) return storage;
  } catch {}
  throw new HttpError(503, "The media bucket is unavailable.");
}
export const folders = ["products","homepage/videos","homepage/posters","collections","campaigns","about","store","branding"];
export function detectMedia(bytes: Uint8Array) {
  const read = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", extension: "jpg" };
  if (bytes[0] === 137 && read(1, 8) === "PNG\r\n\x1a\n") return { mime: "image/png", extension: "png" };
  if (read(0, 4) === "RIFF" && read(8, 12) === "WEBP") return { mime: "image/webp", extension: "webp" };
  if (read(4, 8) === "ftyp" && /^avi[fs]$/.test(read(8, 12))) return { mime: "image/avif", extension: "avif" };
  if (read(4, 8) === "ftyp" && /^(isom|iso[256]|mp4[12]|avc1|M4V )$/.test(read(8, 12))) return { mime: "video/mp4", extension: "mp4" };
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 && read(4, 50).includes("webm")) return { mime: "video/webm", extension: "webm" };
  return null;
}
export function rangeFor(header: string | null, size: number) {
  if (!header) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size < 1) return null;
  const offset = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(offset) && Number.isSafeInteger(end) && offset <= end ? { offset, length: end - offset + 1 } : null;
}
