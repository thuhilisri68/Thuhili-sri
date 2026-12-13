import { neon } from "@neondatabase/serverless";

export const demo = () => !process.env.DATABASE_URL && (process.env.NODE_ENV === "development" || process.env.STOREFRONT_PREVIEW === "1");
export function db() {
  if (!process.env.DATABASE_URL) throw new Error("Database connection unavailable");
  return neon(process.env.DATABASE_URL);
}
