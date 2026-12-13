import { bucket, rangeFor } from "@/lib/r2";
import { handle, HttpError } from "@/lib/http";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ key: string[] }> };
async function read(request: Request, props: Props, headOnly: boolean) {
  try {
    const key = (await props.params).key.join("/");
    if (!/^(?:[a-z]+\/)+[a-f0-9-]+\.(?:avif|jpg|png|webp|mp4|webm)$/.test(key)) throw new HttpError(404, "Media was not found.");
    const storage = bucket();
    const info = await storage.head(key);
    if (!info) throw new HttpError(404, "Media was not found.");
    const headers = new Headers();
    info.writeHttpMetadata(headers as never);
    headers.set("ETag", info.httpEtag);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public,max-age=31536000,immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
    if (request.headers.get("If-None-Match") === info.httpEtag) return new Response(null, { status: 304, headers });
    const range = rangeFor(request.headers.get("range"), info.size);
    if (range === null) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    if (range) headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${info.size}`);
    headers.set("Content-Length", String(range?.length ?? info.size));
    const status = range ? 206 : 200;
    if (headOnly) return new Response(null, { status, headers });
    const object = await storage.get(key, { range });
    if (!object) throw new HttpError(404, "Media was not found.");
    return new Response(object.body as unknown as ReadableStream<Uint8Array>, { status, headers });
  } catch (error) { return handle(error); }
}
export const GET = (request: Request, props: Props) => read(request, props, false);
export const HEAD = (request: Request, props: Props) => read(request, props, true);
