import { scrypt } from "node:crypto";
import { equal, hex } from "./http";

const encoder = new TextEncoder();
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const keyBytes = (value: string) => Uint8Array.from(value.match(/../g) ?? [], item => parseInt(item, 16));
export async function passwordHash(password: string, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const key = await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, output) => error ? reject(error) : resolve(output)));
  return salt + ":" + key.toString("hex");
}
export async function passwordValid(password: string, hash: string) {
  const match = /^[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash);
  const computed = await passwordHash(password, match ? hash.split(":")[0] : "0".repeat(32));
  return match && equal(computed, hash);
}
export function newTotpSecret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), value => alphabet[value & 31]).join("");
}
function base32(secret: string) {
  let count = 0, value = 0;
  const result: number[] = [];
  for (const char of secret) {
    value = (value << 5) | alphabet.indexOf(char);
    count += 5;
    if (count >= 8) result.push((value >>> (count -= 8)) & 255);
  }
  return Uint8Array.from(result);
}
export async function totpAt(secret: string, step: number) {
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(step));
  const key = await crypto.subtle.importKey("raw", base32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = signature[signature.length - 1] & 15;
  const value = new DataView(signature.buffer).getUint32(offset) & 0x7fffffff;
  return (value % 1000000).toString().padStart(6, "0");
}
export async function verifyTotp(secret: string, code: string, time = Date.now()) {
  const step = Math.floor(time / 30000);
  const periods = [step, step - 1, step + 1];
  const codes = await Promise.all(periods.map(period => totpAt(secret, period)));
  const index = codes.findIndex(at => equal(at, code));
  return index === -1 ? null : periods[index];
}
async function encryptionKey(secret: string) {
  const material = await crypto.subtle.digest("SHA-256", encoder.encode("totp-v1:" + secret));
  return crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt","decrypt"]);
}
export async function encryptTotp(seed: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return hex(iv) + ":" + hex(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(secret), encoder.encode(seed)));
}
export async function decryptTotp(seed: string, secret: string) {
  const [iv, data] = seed.split(":");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: keyBytes(iv) }, await encryptionKey(secret), keyBytes(data)));
}
