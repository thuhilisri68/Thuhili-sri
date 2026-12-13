import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";

type Parameter = string | number | boolean | null | undefined;
type Row = Record<string, any>;
type Tag<T> = (strings: TemplateStringsArray, ...params: Parameter[]) => T;
const jsonColumns = new Set(["attributes", "images", "image", "variants", "draft", "published", "customer", "history", "shipment", "values"]);
const flags = new Set(["active", "disabled", "featured", "newest", "bestSeller"]);

function decode(row: Row): Row {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => {
    if (jsonColumns.has(key) && typeof value === "string") return [key, JSON.parse(value)];
    if (flags.has(key) && typeof value === "number") return [key, Boolean(value)];
    return [key, value];
  }));
}

function bound(database: D1Database, statement: string, params: Parameter[]) {
  return database.prepare(statement).bind(...params.map(value => typeof value === "boolean" ? Number(value) : value ?? null));
}

export function d1(database: D1Database) {
  const prepare: Tag<D1PreparedStatement> = (strings, ...params) => bound(database, strings.join("?"), params);
  const query = async (statement: string, ...params: Parameter[]) => (await bound(database, statement, params).all<Row>()).results.map(decode);
  const tag: Tag<Promise<Row[]>> = (strings, ...params) => query(strings.join("?"), ...params);
  return Object.assign(tag, {
    query,
    transaction: async (build: (tx: Tag<D1PreparedStatement>, statement: (sql: string, ...params: Parameter[]) => D1PreparedStatement) => D1PreparedStatement[]) =>
      (await database.batch<Row>(build(prepare, (sql, ...params) => bound(database, sql, params)))).map(result => result.results.map(decode))
  });
}

function binding() {
  try {
    return (getCloudflareContext().env as { DB?: D1Database }).DB;
  } catch {
    return undefined;
  }
}

export const hasDatabase = () => Boolean(binding());
export const demo = () => !hasDatabase() && (process.env.NODE_ENV === "development" || process.env.STOREFRONT_PREVIEW === "1");

export function db(database = binding()) {
  if (!database) throw new Error("Cloudflare D1 binding unavailable");
  return d1(database);
}
