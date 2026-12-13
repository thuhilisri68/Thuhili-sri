import { z } from "zod";
import { db } from "./db";
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const encoder = new TextEncoder();
export function hex(buffer: ArrayBuffer | ArrayBufferView) {
  const bytes = ArrayBuffer.isView(buffer) ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array(buffer);
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}
export async function sha(value: string) { return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
export async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}
export function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
export function secret(name: string) {
  const value = process.env[name];
  if (!value) throw new HttpError(503, "This service is unavailable.");
  return value;
}
export function sameOrigin(request: Request) {
  const expected = process.env.APP_URL || new URL(request.url).origin;
  if (request.headers.get("origin") !== new URL(expected).origin) throw new HttpError(403, "Invalid request origin.");
}
export async function readText(request: Request, limit = 100_000) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "A request body is required.");
  let size = 0, output = "";
  const decoder = new TextDecoder();
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) return output + decoder.decode();
    size += chunk.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new HttpError(413, "Request too large.");
    }
    output += decoder.decode(chunk.value, { stream: true });
  }
}
export async function input<T>(request: Request, schema: z.ZodType<T>, limit?: number) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new HttpError(415, "JSON is required.");
  return schema.parse(JSON.parse(await readText(request, limit)));
}
export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export function handle(error: unknown) {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  if (error instanceof z.ZodError) return json({ error: "Check the submitted fields.", fields: error.issues.map(issue => ({ path: issue.path, message: issue.message })) }, 400);
  if (error instanceof SyntaxError) return json({ error: "Invalid JSON." }, 400);
  if (error instanceof Error && error.message.startsWith("shop: ")) return json({ error: error.message.slice(6) }, 409);
  const detail = error instanceof Error ? [error.message, (error.cause as Error | undefined)?.message].join(" ") : "";
  if (/SQLITE_CONSTRAINT|constraint failed/i.test(detail)) return json({ error: "The change conflicts with an existing record or constraint." }, 409);
  console.error("Request failed", error instanceof Error ? error.name : typeof error);
  return json({ error: "The service is temporarily unavailable." }, 503);
}
export async function limit(request: Request, action: string, max: number, seconds: number, extra = "") {
  const name = [action, request.headers.get("cf-connecting-ip") ?? "local", extra].join(":");
  const key = await sha(name);
  const sql = db();
  const rows = await sql`INSERT INTO rate_limits(key,hits,expires_at) VALUES(${key},1,strftime('%Y-%m-%dT%H:%M:%fZ','now',${seconds + " seconds"}))
    ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN rate_limits.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') THEN 1 ELSE rate_limits.hits+1 END,
    expires_at=CASE WHEN rate_limits.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') THEN excluded.expires_at ELSE rate_limits.expires_at END RETURNING hits`;
  if (Number(rows[0].hits) > max) throw new HttpError(429, "Too many requests. Try again shortly.");
}
export async function turnstile(request: Request, response: string | undefined) {
  const key = process.env.TURNSTILE_SECRET_KEY;
  if (!key && process.env.NODE_ENV !== "production") return;
  if (!key) throw new HttpError(503, "The contact form is temporarily unavailable.");
  if (!response) throw new HttpError(400, "Complete the verification and try again.");
  const form = new URLSearchParams({ secret: key, response });
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.set("remoteip", ip);
  const verification = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form, signal: AbortSignal.timeout(10000) });
  const result = await verification.json() as { success?: boolean; hostname?: string };
  const hostname = process.env.APP_URL ? new URL(process.env.APP_URL).hostname : undefined;
  if (!result.success || (hostname && hostname !== result.hostname)) throw new HttpError(400, "Verification expired. Please try again.");
}
