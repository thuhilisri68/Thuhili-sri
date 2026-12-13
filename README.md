# Thuhili Sri Venkateshwara Silks

A Next.js App Router storefront and administration portal, packaged for Cloudflare Workers with OpenNext. The catalogue covers traditional and modern sarees and men's vesti. Neon PostgreSQL holds published content, stock and orders. Cloudflare R2 holds approved media.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Next.js. With no database configured, the development storefront shows illustrated catalogue examples and allows browsing, filtering, wishlists and the shopping bag. Checkout and enquiry submission require their configured services.

```sh
npm run typecheck
npm test
npm run test:browser
npm run build
```

The browser tests use system Chrome where available. Alternatively, run `npx playwright install chromium` before running the browser suite. The SQL tests execute the migrations on an isolated, in-memory PostgreSQL engine. See the [media requirements](docs/media.md) for dimensions, formats and replacements.

## Prepare the store

1. Copy `.env.example` to `.env.local`. Set `DATABASE_URL` to a dedicated Neon branch and set `AUTH_SECRET` to a long random secret. Keep the same secret on the Worker and in the provisioning terminal.
2. Run `npm run migrate`. Production starts with the six named categories and no products, orders, policies or invented business details. Git tracks each numbered migration and the migration command records its checksum.
3. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_ROLE` in the provisioning terminal. Run `npm run admin:create` and enroll the printed secret in an authenticator. Use `npm run admin:create -- --reset` with the target email and a replacement password for operator-assisted recovery. This rotates the authenticator seed and revokes existing sessions. Remove provisioning credentials from the local environment after enrolment.
4. Sign in at `/admin/login`. Upload the approved images and videos. Put their URLs and alt text into the website or product record. Save and preview website drafts, then publish.
5. Enter actual products, prices, variants and starting inventory. Use the Inventory section for later adjustments. In Shipping Settings, configure official charges, PIN prefixes, free shipping thresholds and applicable tax in basis points. All amounts in admin data are integer paise. More specific PIN prefixes take precedence.
6. Publish approved policy wording, contact and location details, hours, store photographs, social links and brand assets. Verify the product descriptions and media against the real stock.

The public wishlist and bag persist in the browser. The account page links to saved items and token-protected guest order tracking. Product and campaign editors provide form fields, previews, media uploads and an advanced JSON editor. Other records use tables and validated JSON. Product stock snapshots are preserved when a listing is archived or variants are deactivated.

## Cloudflare Workers

Use a Cloudflare account with access to Workers, R2, Queues, Turnstile and the site domain. Provision the resources named in `wrangler.jsonc` or update these names to match your account. Use separate R2 buckets, queues, Neon branches, credentials and hosts for preview and production. Running a local Workers preview requires an OpenNext build. On Windows, run the Worker adapter in WSL or Linux CI if the native build is unsupported by your installed version.

```sh
npm run cf:build
npm run preview -- --env preview
npm run deploy -- --env preview
npm run deploy
```

Keep Worker secrets in Cloudflare. For example, run `npx wrangler secret put DATABASE_URL` and repeat for `AUTH_SECRET`, Razorpay secrets, the WhatsApp access token and Turnstile secret. Pass `--env preview` for preview. Set the non-secret settings from `.env.example` per environment. OpenNext's custom Worker in `worker.ts` handles the scheduled maintenance and notification queue alongside the Next.js route handlers. Local Worker variables go in `.dev.vars`, which is ignored by Git. Use `APP_URL` for the environment's canonical HTTPS origin. Add the domain with Workers & Pages custom domains, or configure the `routes` in Wrangler after the actual hostname is known. Browser interaction routes require the request origin to match `APP_URL`.

The Worker publishes approved media through immutable R2-backed URLs with byte-range support. Uploading a replacement gives it a new key. Prepare optimized WebP, AVIF, H.264 or WebM outside the Worker. The application reads public approved media through its R2 binding.

Reference: [OpenNext Cloudflare deployment](https://opennext.js.org/cloudflare/get-started), [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Neon serverless driver](https://neon.com/docs/serverless/serverless-driver).

## Payment and notifications

- Configure test Razorpay keys for preview and live keys only in production. Enable payment capture for the merchant account. Register `POST /api/payment/webhook` for `payment.authorized`, `payment.captured`, `payment.failed`, `refund.processed` and `refund.failed`, and save the webhook signing secret. The browser callback independently checks the order signature and queries Razorpay before confirming capture.
- On checkout the database calculates current prices, coupons, delivery and tax, then reserves stock. Each checkout key identifies one order. A capture moves reserved stock to sold inside the same database transaction that records payment and queues the notification. Provider events can be replayed safely. Pending orders expire after 20 minutes. Captures received after release stay in review for an operator to resolve. Review gateway state before repeating any ambiguous refund.
- For WhatsApp set the official Cloud API token, phone number ID, API version, recipient and approved order template. Enrol the recipient and only set `WHATSAPP_ADMIN_OPTED_IN=true` after consent. This template takes nine body parameters in order: reference, customer name, mobile, product list, quantity, total, payment status, city and secure admin link. Register `/api/whatsapp/webhook` for delivery updates using `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET`. The notification console shows attempts, provider acceptance IDs, delivery updates and resend controls. Clear provider-reported failures retry with backoff. Reconcile ambiguous acknowledgements with Meta before manually resending.
- Create the Turnstile widget for each hostname and configure both keys. The contact route validates the challenge server-side before storing an enquiry.

Reference: [Razorpay Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), [Razorpay webhook validation](https://razorpay.com/docs/webhooks/validate-test/), [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/), [Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

## Launch verification

Complete a test purchase for a supported PIN with and without a coupon. Verify the amount, the stock ledger, tracking status and the WhatsApp message on the opted-in recipient's device. Repeat with a failed or abandoned payment and verify reservation expiry. Test a refund in the Razorpay test account and review the webhook result. Test each staff role with its own account. Review the published content and run a mobile Lighthouse pass with real campaign media before switching to live credentials.

Service resources, integration acceptance, approved content and the production domain depend on the merchant accounts supplied for deployment.
