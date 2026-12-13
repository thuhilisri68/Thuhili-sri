"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { defaultSite, money, safeHref } from "@/lib/catalog";
import { requestJson } from "./shopping";
import { Picture } from "./media";
import { ProductFields, SiteFields } from "./admin-editors";
import type { AdminSection } from "@/lib/admin-auth";

export const adminLabels: Record<AdminSection, string> = {
  dashboard: "Dashboard", products: "Products", categories: "Categories", inventory: "Inventory", orders: "Orders",
  payments: "Payments", refunds: "Refunds", customers: "Customers", coupons: "Coupons", media: "Media",
  website: "Website", enquiries: "Enquiries", notifications: "Notifications", reports: "Reports",
  users: "Users", settings: "Shipping Settings", "audit-logs": "Audit Logs"
};
export function AdminLogin() {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await requestJson("/api/admin/login", Object.fromEntries(new FormData(event.currentTarget)));
      location.assign("/admin/dashboard");
    } catch (error) { setMessage((error as Error).message); setBusy(false); }
  }
  return <div className="admin-login"><div className="eyebrow">THUHILI STORE ADMINISTRATION</div><h1>Sign In</h1><form className="form-stack" onSubmit={signIn}>
    <label className="form-field">Email<input type="email" name="email" required autoComplete="username" /></label>
    <label className="form-field">Password<input type="password" name="password" required minLength={12} autoComplete="current-password" /></label>
    <label className="form-field">Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" /></label>
    {message && <p className="notice" role="alert">{message}</p>}
    <button className="button primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button><Link className="text-link" href="/">Return to storefront</Link>
  </form></div>;
}
export function AdminLogout() {
  const [error, setError] = useState("");
  return <div><button className="button outline" onClick={async () => {
    try { await requestJson("/api/admin/logout", {}); location.assign("/admin/login"); }
    catch (failure) { setError((failure as Error).message); }
  }}>Sign out</button>{error && <p role="alert">{error}</p>}</div>;
}
type Row = Record<string, unknown>;
const transitions: Record<string, string> = { paid: "confirmed", confirmed: "processing", processing: "packed", packed: "shipped", shipped: "out_for_delivery", out_for_delivery: "delivered" };
const titles: Partial<Record<AdminSection, string>> = { products: "Product details", categories: "Category details", inventory: "Adjust inventory", orders: "Update fulfillment", refunds: "Request full refund", coupons: "Coupon details", website: "Website content", enquiries: "Update enquiry", notifications: "Resend notification", users: "Update staff access", settings: "Shipping zone" };
const templates: Partial<Record<AdminSection, unknown>> = {
  products: { slug: "", name: "", category: "6-yard-sarees", description: "", attributes: { Fabric: "", Colour: "", Length: "", Zari: "", Occasion: "", Care: "" }, images: [], variants: [{ label: "", sku: "", price: 100, stock: 0 }], status: "draft", featured: false, newest: false, bestSeller: false },
  categories: { slug: "", name: "", group: "traditional-sarees", position: 0, active: true },
  inventory: { id: "", delta: 1 }, orders: { ref: "", status: "confirmed" }, refunds: { ref: "" },
  coupons: { code: "", kind: "percent", value: 10, minimum: 0, active: true, maxUses: null, expiresAt: null },
  enquiries: { id: "", state: "reviewed" }, notifications: { orderId: "" },
  users: { id: "", role: "support", disabled: false },
  settings: { name: "", prefix: "", charge: 0, freeThreshold: null, taxBps: 0 }
};
const tableColumns: Partial<Record<AdminSection, string[]>> = {
  products: ["slug","name","category","status"], orders: ["ref","status","total","created_at"], categories: ["slug","name","group","active","position"]
};
function valueText(value: unknown) {
  if (value === null || value === undefined) return "—";
  return typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
}
function Table({ rows, columns = Object.keys(rows[0] ?? {}), inspect, label = "Open" }: { rows: Row[]; columns?: string[]; inspect?: (row: Row) => void; label?: string }) {
  if (!rows.length) return <p className="empty-inline">No records yet.</p>;
  return <div className="admin-table"><table><thead><tr>{columns.map(key => <th key={key} scope="col">{key.replaceAll("_", " ")}</th>)}{inspect && <th scope="col">Action</th>}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{columns.map(key => <td key={key}>{typeof row[key] === "object" && row[key] !== null ? <pre>{valueText(row[key])}</pre> : valueText(row[key])}</td>)}{inspect && <td><button className="button outline" onClick={() => inspect(row)}>{label}</button></td>}</tr>)}</tbody></table></div>;
}
function download(rows: Row[], title: string) {
  const keys = Object.keys(rows[0] ?? {});
  const esc = (value: unknown) => {
    const string = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
    const safe = typeof value === "string" && /^[=+\-@\t\r\n]/.test(string) ? "'" + string : string;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const file = new Blob([[keys.join(","), ...rows.map(row => keys.map(key => esc(row[key])).join(","))].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url; link.download = `thuhili-${title}.csv`; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
function MediaUpload() {
  const [number, setNumber] = useState(0), [status, setStatus] = useState(""), [busy, setBusy] = useState(false), [uploaded, setUploaded] = useState<{ url: string; alt: string }[]>([]);
  const router = useRouter();
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const assets = data.getAll("files") as File[];
    setBusy(true); setStatus(""); setNumber(0); setUploaded([]);
    try {
      for (const [index, file] of assets.entries()) {
        const object = await new Promise<{ url: string; alt: string }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/admin/upload?" + new URLSearchParams({ folder: String(data.get("folder")), alt: String(data.get("alt")) }));
          xhr.upload.onprogress = progress => { if (progress.lengthComputable) setNumber(Math.round((index + progress.loaded / progress.total) * 100 / assets.length)); };
          xhr.onerror = () => reject(new Error("The upload was interrupted."));
          xhr.onload = () => {
            try { const result = JSON.parse(xhr.responseText); if (xhr.status === 201) resolve(result); else reject(new Error(result.error)); }
            catch (error) { reject(error); }
          };
          xhr.send(file);
        });
        setUploaded(items => [...items, object]);
      }
      setStatus("Upload complete.");
      router.refresh();
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="admin-panel form-grid" onSubmit={upload}>
    <label className="form-field">Media folder<select name="folder">{["products","homepage/videos","homepage/posters","collections","campaigns","about","store","branding"].map(folder => <option key={folder}>{folder}</option>)}</select></label>
    <label className="form-field">Alt text<input name="alt" maxLength={180} required /></label>
    <label className="form-field wide">Files<input type="file" name="files" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm" required multiple /></label>
    {busy && <progress className="wide" max="100" value={number} aria-label="Upload progress" />}
    {status && <p className="wide" role="status">{status}</p>}
    {uploaded.map(asset => <code className="wide" key={asset.url}>{asset.url}</code>)}
    <button className="button primary" disabled={busy}>Upload media</button>
  </form>;
}
export function AdminConsole({ section, source, creating, selection, readOnly }: { section: AdminSection; source: unknown; creating?: boolean; selection?: string; readOnly?: boolean }) {
  const router = useRouter();
  const data = source as Row;
  const rows = Array.isArray(source) ? source as Row[] : [];
  const current = rows.find(row => row.slug === selection || row.ref === selection);
  const editDefault = section === "website" ? data.draft ?? defaultSite : section === "orders" && current ? { ref: current.ref, status: transitions[String(current.status)] ?? "confirmed" } : current ?? templates[section];
  const [draft, setDraft] = useState(JSON.stringify(editDefault ?? {}, null, 2)), [detail, setDetail] = useState<Row | undefined>(current), [query, setQuery] = useState("");
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [preview, setPreview] = useState(false);
  const [error, setError] = useState(false);
  const filtered = rows.filter(row => JSON.stringify(row).toLowerCase().includes(query.toLowerCase()));
  const setRecord = (value: unknown) => setDraft(JSON.stringify(value, null, 2));
  const select = (value: unknown) => { setRecord(value); setPreview(false); setMessage(""); };
  const pick = (row: Row) => {
    setDetail(row);
    switch (section) {
      case "orders": return select({ ref: row.ref, status: transitions[String(row.status)] ?? "confirmed", ...(row.status === "packed" ? { carrier: "", reference: "" } : {}) });
      case "inventory": return select({ id: row.id, delta: 1 });
      case "enquiries": return select({ id: row.id, state: row.state === "new" ? "reviewed" : "closed" });
      case "notifications": return select({ orderId: row.order_id });
      case "users": return select({ id: row.id, role: row.role, disabled: row.disabled });
      default: return select(Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null || section === "settings" || section === "coupons")));
    }
  };
  async function save(publish = false) {
    setBusy(true); setMessage("");
    try {
      const parsed = JSON.parse(draft);
      await requestJson("/api/admin/" + section, section === "website" ? { content: parsed, publish } : parsed);
      setError(false); setMessage(section === "website" && publish ? "Published." : "Saved.");
      router.refresh();
    } catch (failure) { setError(true); setMessage((failure as Error).message); }
    finally { setBusy(false); }
  }
  if (section === "dashboard") {
    const metrics = data.metrics as { label: string; value: number }[];
    const revenue = data.revenue as { month: string; paise: string }[];
    const maximum = Math.max(1, ...revenue.map(row => Number(row.paise)));
    return <><div className="admin-grid">{metrics.map(metric => <div className="panel-box" key={metric.label}><p>{metric.label}</p><strong>{metric.label === "Paid order value" ? money(metric.value) : metric.value}</strong></div>)}</div>
      <section className="admin-panel"><h2>Monthly Revenue</h2>{revenue.length ? revenue.map(row => <div className="summary-line" key={row.month}><span>{row.month}</span><meter style={{ width: "60%" }} max={maximum} value={Number(row.paise)}>{money(Number(row.paise))}</meter><span>{money(Number(row.paise))}</span></div>) : <p className="empty-inline">No revenue recorded yet.</p>}</section>
      {([["recent","Recent Orders"],["top","Best-Selling Products"],["payments","Recent Payments"],["enquiries","Recent Enquiries"]] as const).map(([key, title]) => <section className="admin-panel" key={key}><h2>{title}</h2><Table rows={data[key] as Row[]} /></section>)}
    </>;
  }
  let previewData: Row = {};
  try { previewData = JSON.parse(draft); } catch {}
  const poster = section === "website" ? (previewData as unknown as typeof defaultSite).hero?.[0]?.poster : (previewData.images as { url: string; alt: string }[] | undefined)?.[0];
  const heroHeadline = (previewData as unknown as typeof defaultSite).hero?.[0]?.headline;
  const canEdit = Boolean(titles[section]) && !readOnly;
  return <>
    {section === "products" && !creating && <Link className="button primary" href="/admin/products/new">Add product</Link>}
    {section === "media" && <MediaUpload />}
    {rows.length > 0 && <div className="admin-panel"><div className="summary-line"><label className="form-field">Search records<input value={query} onChange={event => setQuery(event.target.value)} /></label>{["products","reports","inventory","orders"].includes(section) && <button className="button outline" onClick={() => download(filtered, section)}>Export CSV</button>}</div><Table rows={filtered} columns={tableColumns[section]} inspect={canEdit && section !== "refunds" ? pick : section === "orders" ? setDetail : undefined} /></div>}
    {!rows.length && Array.isArray(source) && !creating && <p className="empty-inline">No records yet.</p>}
    {section === "inventory" && <><section className="admin-panel"><div className="summary-line"><h2>Stock</h2><button className="button outline" onClick={() => download(data.variants as Row[], "inventory")}>Export CSV</button></div><Table rows={data.variants as Row[]} inspect={pick} label="Adjust" /></section><section className="admin-panel"><h2>Stock Movements</h2><Table rows={data.movements as Row[]} /></section></>}
    {section === "notifications" && <><section className="admin-panel"><h2>Jobs</h2><Table rows={data.jobs as Row[]} inspect={pick} label="Select" /></section><section className="admin-panel"><h2>Delivery Log</h2><Table rows={data.logs as Row[]} /></section></>}
    {section === "media" && <div className="product-grid">{filtered.map(row => <article key={String(row.key)}><div className="product-card-media">{String(row.type).startsWith("video/") ? <video controls preload="none" src={safeHref(String(row.url))} style={{ width: "100%", height: "100%" }} /> : <Picture media={{ url: String(row.url), alt: String(row.alt) }} />}</div><label className="form-field">{String(row.alt)}<input aria-label="Asset URL" value={String(row.url)} readOnly onFocus={event => event.target.select()} /></label></article>)}</div>}
    {section === "orders" && detail && <section className="admin-panel"><h2>{String(detail.ref)}</h2><p>{String(detail.status)} · {money(Number(detail.total))}</p><pre style={{ whiteSpace: "pre-wrap" }}>{valueText(detail.customer)}</pre></section>}
    {canEdit && <section className="admin-panel"><h2>{titles[section]}</h2>
      <p>{section === "website" ? "Save a draft, review the campaign and publish when ready. Use media URLs from the Media page." : "Enter amounts in paise. Edit the selected record or fill in the fields for a new record."}</p>
      <form className="form-stack" onSubmit={event => { event.preventDefault(); if (section === "refunds" && !window.confirm("Request a full refund through Razorpay?")) return; void save(); }}>
        {section === "website" && Array.isArray(previewData.hero) && <SiteFields value={previewData as unknown as typeof defaultSite} onChange={setRecord} />}
        {section === "products" && Array.isArray(previewData.variants) && <ProductFields value={previewData as never} onChange={setRecord} />}
        {section === "website" || section === "products" ? <details className="admin-fieldset"><summary>Advanced record data</summary><label className="form-field">Record data<textarea className="admin-json" spellCheck={false} value={draft} onChange={event => setDraft(event.target.value)} /></label></details> : <label className="form-field">Record data<textarea className="admin-json" spellCheck={false} value={draft} onChange={event => setDraft(event.target.value)} /></label>}
        {message && <p className="notice" role={error ? "alert" : "status"}>{message}</p>}
        <div className="product-actions">
          <button className="button primary" disabled={busy}>{section === "website" ? "Save draft" : section === "refunds" ? "Request refund" : "Save changes"}</button>
          {section === "website" && <button className="button outline" type="button" disabled={busy} onClick={() => { if (window.confirm("Publish content to the storefront?")) void save(true); }}>Publish website</button>}
          {["products","website"].includes(section) && <button className="button outline" type="button" onClick={() => setPreview(!preview)}>{preview ? "Close preview" : "Preview"}</button>}
          {section === "products" && detail && <button className="button outline" type="button" onClick={() => {
            const variants = (detail.variants as Row[]).map((variant, index) => ({ label: variant.label, sku: String(variant.sku) + "-COPY-" + (index + 1), price: variant.price, stock: 0 }));
            select({ ...detail, slug: String(detail.slug) + "-copy", name: String(detail.name) + " copy", status: "draft", variants });
          }}>Duplicate product</button>}
        </div>
      </form>
      {preview && <div className="store-feature">{poster && <Picture media={poster} />}<div><h2>{String(heroHeadline || previewData.name || "Preview")}</h2><p>{String(previewData.description ?? "")}</p></div></div>}
    </section>}
  </>;
}
