import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac } from "node:crypto";
import { checkout, enquiry, quote, productInput, website } from "../src/lib/validation";
import { defaultSite, safeHref } from "../src/lib/catalog";
import { equal, hmac } from "../src/lib/http";
import { encryptTotp, decryptTotp, newTotpSecret, passwordHash, passwordValid, totpAt, verifyTotp } from "../src/lib/credentials";
import { validatePayment } from "../src/lib/razorpay";
import { can } from "../src/lib/admin-auth";
import { detectMedia, rangeFor } from "../src/lib/r2";

const id = "00000000-0000-4000-8000-000000000001";
test("checkout accepts only bounded quantities, unique variants and matching PIN codes", () => {
  const items = [{ id, quantity: 1 }];
  assert(quote.safeParse({ items, pin: "600001" }).success);
  assert(!quote.safeParse({ items: [...items, ...items], pin: "600001" }).success);
  assert(!quote.safeParse({ items: [{ id, quantity: 11 }], pin: "600001" }).success);
  const customer = { name: "Test Customer", mobile: "9000000000", email: "test@example.test", door: "1", street: "Test Street", city: "Chennai", district: "Chennai", state: "Tamil Nadu", pin: "600002" };
  assert(!checkout.safeParse({ items, pin: "600001", key: id, customer }).success);
  assert(checkout.safeParse({ items, pin: "600002", key: id, customer }).success);
  assert(!enquiry.safeParse({ name: "Test", message: "x" }).success);
});
test("payment signatures are calculated over the original payload", async () => {
  const raw = '{ "event": "payment.captured" }';
  const expected = createHmac("sha256", "test-secret").update(raw).digest("hex");
  assert(equal(await hmac("test-secret", raw), expected));
  assert(!equal(await hmac("test-secret", JSON.stringify(JSON.parse(raw))), expected));
  assert.throws(() => validatePayment({ id: "pay_test", order_id: "order_test", currency: "INR", amount: 5000, status: "captured" }, "order_test", 5001), /do not match/);
});
test("MFA seed encryption and code verification, then password hash checking", async () => {
  const seed = newTotpSecret(), secret = "a long integration test secret value", time = 1234560000000;
  const encrypted = await encryptTotp(seed, secret);
  assert.notEqual(encrypted, seed);
  assert.equal(await decryptTotp(encrypted, secret), seed);
  await assert.rejects(decryptTotp(encrypted, "wrong secret"));
  const at = Math.floor(time / 30000), code = await totpAt(seed, at);
  assert.equal(await verifyTotp(seed, code, time), at);
  assert.equal(await verifyTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "287082", 59_000), 1);
  const password = await passwordHash("test credential phrase");
  assert(await passwordValid("test credential phrase", password));
  assert(!(await passwordValid("invalid credential phrase", password)));
});
test("role grants and publication validation", () => {
  assert(can("super", "audit-logs"));
  assert(can("inventory", "inventory"));
  assert(!can("inventory", "products"));
  assert(!can("content", "orders"));
  assert(website.safeParse(defaultSite).success);
  assert(!website.safeParse({ ...defaultSite, hero: [{ ...defaultSite.hero[0], link: "javascript:alert(1)" }] }).success);
  assert(!productInput.safeParse({ name: "Example", status: "published" }).success);
  assert.equal(safeHref("//example.test"), undefined);
});
test("media signature allowlist and video byte ranges", () => {
  const encoder = new TextEncoder();
  assert.equal(detectMedia(encoder.encode("1234ftypisom"))?.mime, "video/mp4");
  assert.equal(detectMedia(encoder.encode("<svg onload='alert(1)'/>")), null);
  assert.deepEqual(rangeFor("bytes=20-39", 100), { offset: 20, length: 20 });
  assert.deepEqual(rangeFor("bytes=-10", 100), { offset: 90, length: 10 });
  assert.equal(rangeFor("bytes=101-", 100), null);
});
