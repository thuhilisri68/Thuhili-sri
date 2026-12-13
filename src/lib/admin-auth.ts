import { cookies } from "next/headers";
import { db, hasDatabase } from "./db";
import { decryptTotp, passwordValid, verifyTotp } from "./credentials";
import { hex, HttpError, limit, secret, sha } from "./http";
export const adminCookie = "thuhili_admin";
export const roles = ["super","product","inventory","order","content","support"] as const;
export type Role = typeof roles[number];
export type Admin = { id: string; email: string; role: Role };
const permissions = {
  dashboard: roles, products: ["product"], categories: ["product","content"], inventory: ["inventory","product"],
  orders: ["order","support"], payments: ["order"], refunds: ["order"], customers: ["order","support"],
  coupons: ["order"], media: ["product","content"], website: ["content"], enquiries: ["support"],
  notifications: ["order"], reports: ["order","inventory"], users: [], settings: [], "audit-logs": []
} satisfies Record<string, readonly Role[]>;
export type AdminSection = keyof typeof permissions;
export const adminSections = Object.keys(permissions) as AdminSection[];
export const can = (role: Role, section: AdminSection) => role === "super" || (permissions[section] as readonly Role[]).includes(role);
export async function getAdmin() {
  const session = (await cookies()).get(adminCookie)?.value;
  if (!session || !/^[a-f0-9]{64}$/.test(session) || !hasDatabase()) return null;
  const sql = db();
  const [admin] = await sql`SELECT u.id,u.email,u.role FROM admin_sessions s JOIN admin_users u ON s.user_id=u.id
    WHERE s.token_hash=${await sha(session)} AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND NOT u.disabled` as Admin[];
  return admin ?? null;
}
export async function requireAdmin(section: AdminSection) {
  const admin = await getAdmin();
  if (!admin) throw new HttpError(401, "Sign in to continue.");
  if (!can(admin.role, section)) throw new HttpError(403, "You do not have permission for this action.");
  return admin;
}
export async function authenticate(request: Request, email: string, password: string, code: string) {
  await limit(request, "admin-ip", 20, 900);
  await limit(request, "admin-email", 8, 900, email);
  const sql = db();
  const [user] = await sql`SELECT * FROM admin_users WHERE email=${email} AND NOT disabled`;
  if (!(await passwordValid(password, user?.password_hash ?? "")) || !user) throw new HttpError(401, "The sign-in details were not accepted.");
  const step = await verifyTotp(await decryptTotp(user.mfa_secret, secret("AUTH_SECRET")), code);
  if (step === null) throw new HttpError(401, "The sign-in details were not accepted.");
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await sha(raw);
  const [rows] = await sql.transaction(tx => [
    tx`UPDATE admin_users SET last_mfa_step=${step} WHERE id=${user.id} AND COALESCE(last_mfa_step,0)<${step}
      AND NOT disabled AND password_hash=${user.password_hash} AND mfa_secret=${user.mfa_secret} RETURNING id`,
    tx`INSERT INTO admin_sessions(token_hash,user_id,expires_at)
      SELECT ${hash},${user.id},strftime('%Y-%m-%dT%H:%M:%fZ','now','+8 hours') WHERE changes()=1`,
    tx`INSERT INTO audit_log(actor_id,action) SELECT ${user.id},'login' WHERE changes()=1`
  ]);
  if (!rows.length) throw new HttpError(401, "Use a new authenticator code and try again.");
  (await cookies()).set(adminCookie, raw, { httpOnly: true, path: "/", secure: process.env.NODE_ENV === "production", sameSite: "strict", maxAge: 8 * 3600 });
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get(adminCookie)?.value;
  if (token && hasDatabase()) {
    const sql = db();
    await sql`DELETE FROM admin_sessions WHERE token_hash=${await sha(token)}`;
  }
  jar.delete(adminCookie);
}
