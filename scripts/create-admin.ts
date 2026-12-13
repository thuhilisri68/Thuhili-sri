import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { encryptTotp, newTotpSecret, passwordHash } from "../src/lib/credentials";

async function provision() {
  const email = z.email().parse(process.env.ADMIN_EMAIL?.trim().toLowerCase());
  const password = z.string().min(16).max(200).parse(process.env.ADMIN_PASSWORD);
  const role = z.enum(["super","product","inventory","order","content","support"]).parse(process.env.ADMIN_ROLE ?? "super");
  const secret = z.string().min(32).parse(process.env.AUTH_SECRET);
  const url = z.string().min(1).parse(process.env.DATABASE_URL);
  const sql = neon(url);
  const seed = newTotpSecret();
  const hash = await passwordHash(password);
  const encrypted = await encryptTotp(seed, secret);
  if (process.argv.includes("--reset")) {
    await sql.transaction(tx => [
      tx`UPDATE admin_users SET password_hash=${hash},mfa_secret=${encrypted},last_mfa_step=NULL WHERE email=${email}`,
      tx`DELETE FROM admin_sessions WHERE user_id=(SELECT id FROM admin_users WHERE email=${email})`,
      tx`INSERT INTO audit_log(actor_id,action,target) SELECT id,'credentials.reset',email FROM admin_users WHERE email=${email}`
    ]);
  } else {
    await sql`INSERT INTO admin_users(email,password_hash,role,mfa_secret) VALUES(${email},${hash},${role},${encrypted})`;
  }
  process.stdout.write("Enter this one-time enrollment secret in your authenticator app, then clear the terminal output.\n" + seed + "\n");
}
void provision().catch(error => {
  console.error("Admin provisioning failed.", error instanceof z.ZodError ? error.issues.map(issue => issue.message).join(", ") : error instanceof Error ? error.name : "");
  process.exitCode = 1;
});
