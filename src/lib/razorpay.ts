import { HttpError, secret } from "./http";
export class GatewayError extends Error {
  constructor(public status: number) { super("Razorpay request failed"); }
}
export type GatewayPayment = { id: string; order_id: string; currency: string; amount: number; status: string };
export async function razor<T>(path: string, payload?: Record<string, unknown>): Promise<T> {
  const credentials = btoa(`${secret("RAZORPAY_KEY_ID")}:${secret("RAZORPAY_KEY_SECRET")}`);
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/json" },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
    cache: "no-store", signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new GatewayError(response.status);
  return response.json() as Promise<T>;
}
export function validatePayment(payment: GatewayPayment, gateway: string, total: number) {
  if (payment.order_id !== gateway || payment.currency !== "INR" || payment.amount !== total) throw new HttpError(409, "Payment details do not match the order.");
}
