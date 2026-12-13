import { revalidateTag } from "next/cache";
import { z } from "zod";
import { adminSections, authenticate, logout, requireAdmin, type AdminSection } from "@/lib/admin-auth";
import { adminData, change, publicMediaUrl } from "@/lib/admin-store";
import { db, hasDatabase } from "@/lib/db";
import { handle, HttpError, input, json, limit, sameOrigin } from "@/lib/http";
import { bucket, detectMedia, folders } from "@/lib/r2";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ operation: string }> };
function sectionFor(operation: string) {
  if (!adminSections.includes(operation as AdminSection)) throw new HttpError(404, "Admin section not found.");
  return operation as AdminSection;
}
export async function GET(_request: Request, { params }: Props) {
  try {
    const section = sectionFor((await params).operation);
    await requireAdmin(section);
    return json(await adminData(section));
  } catch (error) { return handle(error); }
}
export async function POST(request: Request, { params }: Props) {
  try {
    const operation = (await params).operation;
    sameOrigin(request);
    if (operation === "login") {
      if (!hasDatabase()) throw new HttpError(503, "Set up the database before signing in.");
      const value = await input(request, z.object({ email: z.email().max(180).transform(value => value.toLowerCase()), password: z.string().min(12).max(200), code: z.string().regex(/^\d{6}$/) }));
      await authenticate(request, value.email, value.password, value.code);
      return json({ signedIn: true });
    }
    if (operation === "logout") {
      await logout();
      return json({ signedOut: true });
    }
    if (operation === "upload") {
      const admin = await requireAdmin("media");
      await limit(request, "upload", 35, 600, admin.id);
      const url = new URL(request.url);
      const folder = url.searchParams.get("folder") ?? "", alt = url.searchParams.get("alt")?.trim() ?? "";
      if (!folders.includes(folder) || !alt || alt.length > 180) throw new HttpError(400, "Choose a media folder and enter alt text.");
      const chunk = request.body?.getReader();
      if (!chunk) throw new HttpError(400, "Choose a file.");
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let bytes = 0;
      while (true) {
        const item = await chunk.read();
        if (item.done) break;
        bytes += item.value.byteLength;
        if (bytes > 20 * 1024 * 1024) { await chunk.cancel(); throw new HttpError(413, "Upload files of 20 MB or less."); }
        parts.push(new Uint8Array(item.value));
      }
      const asset = new Blob(parts);
      const detection = detectMedia(new Uint8Array(await asset.slice(0, 80).arrayBuffer()));
      if (!detection || (detection.mime.startsWith("image/") && bytes > 5 * 1024 * 1024)) throw new HttpError(400, "Use optimized JPEG, PNG, WebP, AVIF, MP4 or WebM files.");
      const key = `${folder}/${crypto.randomUUID()}.${detection.extension}`;
      const storage = bucket();
      await storage.put(key, await asset.arrayBuffer(), { httpMetadata: { contentType: detection.mime, cacheControl: "public,max-age=31536000,immutable" } });
      const sql = db();
      try {
        await sql.transaction(tx => [
          tx`INSERT INTO media_assets(key,type,size,alt) VALUES(${key},${detection.mime},${bytes},${alt})`,
          tx`INSERT INTO audit_log(actor_id,action,target) VALUES(${admin.id},'media.upload',${key})`
        ]);
      } catch (error) { await storage.delete(key); throw error; }
      return json({ url: publicMediaUrl(key), alt, type: detection.mime }, 201);
    }
    const section = sectionFor(operation);
    const admin = await requireAdmin(section);
    await limit(request, "admin-write", 100, 600, admin.id);
    const result = await change(section, await input(request, z.unknown(), 500000), admin);
    if (["website","products","inventory","categories"].includes(section)) revalidateTag("storefront");
    return json({ result });
  } catch (error) { return handle(error); }
}
