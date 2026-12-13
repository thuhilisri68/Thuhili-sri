"use client";
import { useState, type FormEvent } from "react";
import Script from "next/script";
import { requestJson } from "./shopping";

export function ContactForm({ siteKey }: { siteKey?: string }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [ok, setOk] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    const form = event.currentTarget;
    try {
      await requestJson("/api/contact", Object.fromEntries(new FormData(form)));
      setOk(true);
      form.reset();
      setMessage("Your enquiry has been received.");
    } catch (error) { setOk(false); setMessage((error as Error).message); }
    finally {
      setBusy(false);
      (window as Window & { turnstile?: { reset: () => void } }).turnstile?.reset();
    }
  }
  return <form className="form-grid" onSubmit={send}>
    <label className="form-field">Name<input name="name" autoComplete="name" required maxLength={120} /></label>
    <label className="form-field">Mobile number<input name="mobile" autoComplete="tel" type="tel" required maxLength={20} /></label>
    <label className="form-field">Email<input name="email" type="email" autoComplete="email" required maxLength={180} /></label>
    <label className="form-field">Enquiry category<select name="category"><option>Products</option><option>Orders</option><option>Store visit</option><option>Other</option></select></label>
    <label className="form-field wide">Product reference (optional)<input name="reference" maxLength={120} /></label>
    <label className="form-field wide">Message<textarea name="message" required minLength={8} maxLength={3000} /></label>
    {siteKey && <div className="wide"><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" /><div className="cf-turnstile" data-sitekey={siteKey} data-size="flexible" /></div>}
    {message && <p className="notice wide" role={ok ? "status" : "alert"}>{message}</p>}
    <button className="button primary wide" disabled={busy}>{busy ? "Sending enquiry…" : "Send enquiry"}</button>
  </form>;
}
