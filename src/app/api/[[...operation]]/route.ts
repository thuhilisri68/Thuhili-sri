import { db } from "@/lib/db";
import { handle, HttpError, input, json, limit, readText, sameOrigin, turnstile } from "@/lib/http";
import { checkPayment, createCheckout, paymentWebhook, trackOrder } from "@/lib/orders";
import { checkout, enquiry, quote, trackingInput, verification } from "@/lib/validation";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ operation?: string[] }> };
export async function POST(request: Request, context: Context) {
  try {
    const route = (await context.params).operation?.join("/");
    if (route === "payment/webhook") return json(await paymentWebhook(await readText(request), request.headers.get("x-razorpay-signature") ?? "", request.headers.get("x-razorpay-event-id")));
    if (!route || !["quote","checkout","payment/verify","track","contact"].includes(route)) throw new HttpError(404, "Service not found.");
    sameOrigin(request);
    if (!process.env.DATABASE_URL) throw new HttpError(503, "This service is unavailable in the storefront preview.");
    await limit(request, route, route === "quote" ? 100 : route === "checkout" ? 15 : 30, 600);
    switch (route) {
      case "quote": {
        const body = await input(request, quote);
        const sql = db();
        const [row] = await sql`SELECT calculate_quote(${JSON.stringify(body.items)}::jsonb,${body.pin},${body.coupon})-'lines' AS result`;
        return json(row.result);
      }
      case "checkout": return json(await createCheckout(await input(request, checkout)));
      case "payment/verify": return json(await checkPayment(await input(request, verification)));
      case "track": return json(await trackOrder((await input(request, trackingInput)).token));
      case "contact": {
        const { "cf-turnstile-response": captcha, ...contact } = await input(request, enquiry);
        await turnstile(request, captcha);
        const sql = db();
        await sql`INSERT INTO enquiries(customer) VALUES(${JSON.stringify(contact)}::jsonb)`;
        return json({ received: true }, 201);
      }
      default: throw new HttpError(404, "Service not found.");
    }
  } catch (error) { return handle(error); }
}
