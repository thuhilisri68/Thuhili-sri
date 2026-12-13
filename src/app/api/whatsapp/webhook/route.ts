import { db } from "@/lib/db";
import { equal, handle, hmac, HttpError, json, readText, secret } from "@/lib/http";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const token = query.get("hub.verify_token") ?? "";
    if (query.get("hub.mode") !== "subscribe" || !equal(token, secret("WHATSAPP_VERIFY_TOKEN"))) throw new HttpError(403, "Verification was not accepted.");
    const challenge = query.get("hub.challenge") ?? "";
    return new Response(challenge, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
  } catch (error) { return handle(error); }
}
export async function POST(request: Request) {
  try {
    const raw = await readText(request);
    const signature = "sha256=" + await hmac(secret("WHATSAPP_APP_SECRET"), raw);
    if (!equal(signature, request.headers.get("x-hub-signature-256") ?? "")) throw new HttpError(400, "Invalid webhook signature.");
    const payload = JSON.parse(raw);
    if (payload.object !== "whatsapp_business_account" || !Array.isArray(payload.entry)) throw new HttpError(400, "Unexpected webhook payload.");
    const sql = db();
    for (const entry of payload.entry) {
      if (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID && entry.id !== process.env.WHATSAPP_BUSINESS_ACCOUNT_ID) continue;
      for (const change of Array.isArray(entry.changes) ? entry.changes : []) {
        for (const event of Array.isArray(change.value?.statuses) ? change.value.statuses : []) {
          if (!["sent","delivered","read","failed"].includes(event.status) || typeof event.id !== "string" || !event.id.startsWith("wamid.") || event.id.length > 250) continue;
          await sql`INSERT INTO notification_events(provider_id,status,order_id)
            SELECT ${event.id},${event.status},order_id FROM notification_jobs WHERE provider_id=${event.id}
            ON CONFLICT(provider_id,status) DO NOTHING`;
        }
      }
    }
    return json({ received: true });
  } catch (error) { return handle(error); }
}
