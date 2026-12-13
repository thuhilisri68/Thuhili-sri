import { readdir, readFile } from "node:fs/promises";
import { Client } from "@neondatabase/serverless";
import { createHash } from "node:crypto";
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL.");
const client = new Client(process.env.DATABASE_URL);
const folder = new URL("../db/migrations/", import.meta.url);
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(617129)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz DEFAULT now())");
  const files = (await readdir(folder)).filter(file => /^\d{3}_[a-z_]+\.sql$/.test(file)).sort();
  for (const file of files) {
    const source = await readFile(new URL(file, folder), "utf8");
    const checksum = createHash("sha256").update(source).digest("hex");
    const previous = (await client.query("SELECT checksum FROM schema_migrations WHERE version=$1", [file])).rows[0];
    if (previous && previous.checksum !== checksum) throw new Error("Applied migration differs from " + file);
    if (previous) continue;
    await client.query("BEGIN");
    try {
      await client.query(source);
      await client.query("INSERT INTO schema_migrations(version,checksum) VALUES($1,$2)", [file, checksum]);
      await client.query("COMMIT");
      console.log("Applied " + file);
    } catch (error) { await client.query("ROLLBACK"); throw error; }
  }
} finally { await client.end(); }
