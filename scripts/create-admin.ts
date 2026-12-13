import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { encryptTotp, newTotpSecret, passwordHash } from "../src/lib/credentials";

const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";

async function provision() {
  const email = literal(z.email().parse(process.env.ADMIN_EMAIL?.trim().toLowerCase()));
  const password = z.string().min(16).max(200).parse(process.env.ADMIN_PASSWORD);
  const role = literal(z.enum(["super","product","inventory","order","content","support"]).parse(process.env.ADMIN_ROLE ?? "super"));
  const secret = z.string().min(32).parse(process.env.AUTH_SECRET);
  const seed = newTotpSecret();
  const hash = literal(await passwordHash(password));
  const encrypted = literal(await encryptTotp(seed, secret));
  const reset = process.argv.includes("--reset");
  const remote = process.argv.includes("--remote");
  const preview = process.argv.includes("--preview");
  const statement = reset ? `
    UPDATE admin_users SET password_hash=${hash},mfa_secret=${encrypted},last_mfa_step=NULL WHERE email=${email}${remote ? "" : " RETURNING id"};
    DELETE FROM admin_sessions WHERE user_id=(SELECT id FROM admin_users WHERE email=${email});
    INSERT INTO audit_log(actor_id,action,target) SELECT id,'credentials.reset',email FROM admin_users WHERE email=${email};
  ` : `INSERT INTO admin_users(email,password_hash,role,mfa_secret) VALUES(${email},${hash},${role},${encrypted});`;

  const directory = mkdtempSync(join(tmpdir(), "thuhili-admin-"));
  try {
    const file = join(directory, "provision.sql");
    writeFileSync(file, statement, { mode: 0o600 });
    const args = ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", remote ? "--remote" : "--local", "--json"];
    if (preview) args.push("--env", "preview");
    const execute = (...query: string[]) => {
      const result = JSON.parse(execFileSync(process.execPath, [...args, ...query], {
        encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
      })) as { success: boolean; results: unknown[] }[];
      if (!result?.length || result.some(step => !step.success)) throw new Error("D1 could not provision the admin account.");
      return result;
    };
    if (reset && remote && !execute("--command", "SELECT id FROM admin_users WHERE email=" + email)[0].results.length) {
      throw new Error("Admin account was not found.");
    }
    const result = execute("--file", file);
    if (reset && !remote && !result[0].results.length) throw new Error("Admin account was not found.");
  } finally {
    rmSync(join(directory, "provision.sql"), { force: true });
    rmSync(directory, { force: true, recursive: true });
  }
  process.stdout.write("Enter this one-time enrollment secret in your authenticator app, then clear the terminal output.\n" + seed + "\n");
}
void provision().catch(error => {
  console.error("Admin provisioning failed.", error instanceof z.ZodError ? error.issues.map(issue => issue.message).join(", ") : error instanceof Error ? error.name : "");
  process.exitCode = 1;
});
