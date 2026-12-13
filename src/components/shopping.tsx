"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { money, type Product } from "@/lib/catalog";
import { Picture } from "./media";
import { ProductGrid } from "./product-cards";
import { useShop } from "./shop-state";

type Quote = { subtotal: number; discount: number; shipping: number; tax: number; total: number };
type RazorResult = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorClass = new(options: Record<string, unknown>) => { open(): void; on(event: string, fn: () => void): void };
let razorLoader: Promise<RazorClass> | undefined;
function razorpay() {
  if (!razorLoader) razorLoader = new Promise<RazorClass>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => {
      const Constructor = (window as Window & { Razorpay?: RazorClass }).Razorpay;
      if (Constructor) resolve(Constructor); else reject(new Error("Unable to load Razorpay."));
    };
    script.onerror = () => { script.remove(); reject(new Error("Unable to load Razorpay.")); };
    document.head.appendChild(script);
  }).catch(error => { razorLoader = undefined; throw error; });
  return razorLoader;
}
export async function requestJson(url: string, payload?: unknown) {
  const response = await fetch(url, payload === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "The request could not be completed.");
  return result;
}
export function Totals({ quote }: { quote: Quote }) {
  return <div className="totals"><div><span>Subtotal</span><span>{money(quote.subtotal)}</span></div><div><span>Discount</span><span>−{money(quote.discount)}</span></div><div><span>Shipping</span><span>{money(quote.shipping)}</span></div><div><span>Tax</span><span>{money(quote.tax)}</span></div><div><span>Total</span><span>{money(quote.total)}</span></div></div>;
}
export function Bag({ compact = false }: { compact?: boolean }) {
  const { lines, setQuantity, setBagOpen } = useShop();
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  if (!lines.length) return <div className="bag-content"><p>Your shopping bag is empty.</p><Link className="button primary" href="/collection" onClick={() => setBagOpen(false)}>Explore collection <ArrowRight size={15} /></Link></div>;
  return <div className="bag-content">
    {lines.map(line => <div className="bag-row" key={line.id}><Picture media={line.image} /><div><Link href={`/product/${line.slug}`} onClick={() => setBagOpen(false)}>{line.name}</Link><small>{line.label} · {money(line.price)}</small><div className="qty"><button aria-label={`Decrease ${line.name} quantity`} onClick={() => setQuantity(line.id, line.quantity - 1)}><Minus size={13} /></button><span>{line.quantity}</span><button disabled={line.quantity >= Math.min(line.available, 10)} aria-label={`Increase ${line.name} quantity`} onClick={() => setQuantity(line.id, line.quantity + 1)}><Plus size={13} /></button></div></div><button className="icon-button" aria-label={`Remove ${line.name}`} onClick={() => setQuantity(line.id, 0)}><Trash2 size={16} /></button></div>)}
    <div className="summary-line"><strong>Subtotal</strong><strong>{money(subtotal)}</strong></div>
    <p>Shipping, applicable tax and coupon discounts are calculated at checkout.</p>
    <Link className="button primary" href="/checkout" onClick={() => setBagOpen(false)}>Proceed to checkout <ArrowRight size={15} /></Link>
    <Link className="text-link" href={compact ? "/cart" : "/collection"} onClick={() => setBagOpen(false)}>{compact ? "View shopping bag" : "Continue shopping"}</Link>
  </div>;
}
export function Wishlist({ products }: { products: Product[] }) {
  const { wishlist } = useShop();
  const saved = products.filter(product => wishlist.includes(product.slug));
  return saved.length ? <ProductGrid products={saved} /> : <div className="bag-content"><p>Your wishlist is empty.</p><Link className="text-link" href="/collection">Explore collection <ArrowRight size={15} /></Link></div>;
}
const addressFields = [
  ["name", "Full name", "text", "name"], ["mobile", "Mobile number", "tel", "tel"], ["email", "Email", "email", "email"],
  ["door", "House or door number", "text", "address-line1"], ["street", "Street address", "text", "address-line2"],
  ["landmark", "Landmark (optional)", "text", "off"], ["city", "City", "text", "address-level2"], ["district", "District", "text", "address-level3"],
  ["state", "State", "text", "address-level1"], ["pin", "PIN code", "text", "postal-code"]
];
export function Checkout({ preview }: { preview: boolean }) {
  const { lines, clear } = useShop();
  const [pin, setPin] = useState(""), [coupon, setCoupon] = useState(""), [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<Quote>(), [error, setError] = useState(""), [quoteError, setQuoteError] = useState("");
  const payloadKey = JSON.stringify({ items: lines.map(({ id, quantity }) => ({ id, quantity })), pin, coupon });
  useEffect(() => {
    setQuote(undefined); setQuoteError("");
    if (preview || pin.length !== 6 || !lines.length) return;
    let current = true;
    const timer = setTimeout(() => {
      requestJson("/api/quote", JSON.parse(payloadKey)).then(total => { if (current) setQuote(total); }).catch((failure: Error) => { if (current) setQuoteError(failure.message); });
    }, 260);
    return () => { current = false; clearTimeout(timer); };
  }, [payloadKey, pin.length, lines.length, preview]);
  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    const customer = Object.fromEntries(new FormData(event.currentTarget));
    const basket = JSON.parse(payloadKey);
    const state = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ basket, customer })))), byte => byte.toString(16).padStart(2, "0")).join("");
    try {
      const Constructor = await razorpay();
      let key = crypto.randomUUID() as string;
      try {
        const previous = JSON.parse(sessionStorage.getItem("thuhili-checkout") ?? "null");
        if (previous?.state === state) key = previous.key;
        else sessionStorage.setItem("thuhili-checkout", JSON.stringify({ state, key }));
      } catch {}
      const order = await requestJson("/api/checkout", { ...basket, customer, key });
      const confirmation = () => {
        clear();
        sessionStorage.removeItem("thuhili-checkout");
        location.assign(`/order-success#${encodeURIComponent(order.token)}`);
      };
      if (order.paid) { confirmation(); return; }
      const gateway = new Constructor({
        key: order.publicKey, order_id: order.gatewayOrder, amount: order.total, currency: "INR",
        name: "Thuhili Sri Venkateshwara Silks", theme: { color: "#800020" },
        prefill: { name: customer.name, email: customer.email, contact: customer.mobile },
        handler: async (response: RazorResult) => {
          try {
            const payment = await requestJson("/api/payment/verify", { ...response, token: order.token });
            if (payment.paid) confirmation();
            else location.assign(`/track-order#${encodeURIComponent(order.token)}`);
          } catch (failure) { setError((failure as Error).message); setBusy(false); }
        },
        modal: { ondismiss: () => { setBusy(false); setError("Payment window closed. You can retry your payment."); } }
      });
      gateway.on("payment.failed", () => { setError("The payment did not complete. Check the payment window to retry."); });
      gateway.open();
    } catch (failure) {
      const message = (failure as Error).message;
      if (message.startsWith("This reservation expired")) {
        try { sessionStorage.removeItem("thuhili-checkout"); } catch {}
      }
      setError(message); setBusy(false);
    }
  }
  if (!lines.length) return <Bag />;
  const subtotal = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <div className="side-layout">
    <form className="form-grid" onSubmit={pay}>
      {addressFields.map(([key, label, type, complete]) => <label className="form-field" key={key}>{label}<input name={key} type={type} autoComplete={complete} required={key !== "landmark"} maxLength={120} {...(key === "pin" ? { inputMode: "numeric", pattern: "[1-9][0-9]{5}", value: pin, onChange: event => setPin(event.target.value.replace(/\D/g, "").slice(0, 6)) } : {})} /></label>)}
      <label className="form-field wide">Delivery instructions (optional)<textarea name="instructions" maxLength={500} /></label>
      {error && <p className="notice wide" role="alert">{error}</p>}
      {preview && <p className="notice wide">Payments are unavailable in the development catalogue.</p>}
      <button className="button primary wide" disabled={preview || busy || !quote}>{busy ? "Opening payment…" : "Pay with Razorpay"}</button>
    </form>
    <aside className="panel-box"><h2 style={{ fontSize: 36, marginBottom: 14 }}>Order Summary</h2>{lines.map(line => <div className="summary-line" key={line.id}><span>{line.name} × {line.quantity}</span><span>{money(line.price * line.quantity)}</span></div>)}
      <label className="form-field" style={{ margin: "15px 0" }}>Coupon code<input value={coupon} maxLength={24} onChange={event => setCoupon(event.target.value.toUpperCase())} /></label>
      {quote ? <Totals quote={quote} /> : <div className="summary-line"><span>Estimated subtotal</span><strong>{money(subtotal)}</strong></div>}
      {quoteError && <p className="notice" role="alert">{quoteError}</p>}
    </aside>
  </div>;
}
const trackingLabels: Record<string, string> = { pending: "Payment pending", paid: "Payment confirmed", confirmed: "Order confirmed", processing: "Processing", packed: "Packed", shipped: "Shipped", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled", refund_initiated: "Refund initiated", refunded: "Refunded", review: "Payment under review" };
type Tracking = { ref: string; status: string; total: number; history: { status: string; at: string }[]; shipment?: { carrier: string; reference: string } };
export function Track({ success = false }: { success?: boolean }) {
  const [token, setToken] = useState(""), [order, setOrder] = useState<Tracking>(), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function track(value: string) {
    setBusy(true); setError(""); setOrder(undefined);
    try { setOrder(await requestJson("/api/track", { token: value.trim() })); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const value = decodeURIComponent(location.hash.slice(1));
    if (/^[a-f0-9]{64}$/.test(value)) { setToken(value); void track(value); }
  }, []);
  return <div className="form-stack">
    <form className="form-stack" onSubmit={event => { event.preventDefault(); void track(token); }}><label className="form-field">Order tracking token<input value={token} onChange={event => setToken(event.target.value)} required pattern="[a-fA-F0-9]{64}" maxLength={64} /></label><button className="button primary" disabled={busy}>{busy ? "Looking up order…" : "Check order status"}</button></form>
    {error && <p className="notice" role="alert">{error}</p>}
    {order && <section className="panel-box" aria-live="polite"><h2>{success && ["paid", "confirmed", "processing", "packed", "shipped", "delivered"].includes(order.status) ? "Thank you for your order." : trackingLabels[order.status] ?? order.status}</h2><p>Order {order.ref} · {money(order.total)}</p><ol className="tracking-list">{order.history.map((entry, index) => <li key={index}>{trackingLabels[entry.status] ?? entry.status} · {new Date(entry.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</li>)}</ol>{order.shipment && <p>{order.shipment.carrier} · {order.shipment.reference}</p>}</section>}
  </div>;
}
