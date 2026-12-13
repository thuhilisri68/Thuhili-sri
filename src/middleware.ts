import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://checkout.razorpay.com https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' https: blob:",
    "font-src 'self'",
    "frame-src https://*.razorpay.com https://challenges.cloudflare.com https://maps.google.com https://www.google.com",
    `connect-src 'self' https://*.razorpay.com https://challenges.cloudflare.com${dev ? " ws:" : ""}`,
    "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self' https://*.razorpay.com"
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  if (request.nextUrl.protocol === "https:") response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}
export const config = { matcher: ["/((?!api|_next/static|_next/image|demo|icon.svg|robots.txt|sitemap.xml).*)"] };
