import type { Database } from "bun:sqlite";
import { all, execute, one } from "./client.ts";

export interface Product {
  id: number;
  name: string;
  blurb: string;
  link: string | null;
  tags: string[];
  active: boolean;
  createdAt: string;
}

interface ProductRow {
  id: number;
  name: string;
  blurb: string;
  link: string | null;
  tags: string;
  active: number;
  created_at: string;
}

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string") : [];
  } catch {
    return [];
  }
}

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    blurb: row.blurb,
    link: row.link,
    tags: parseTags(row.tags),
    active: row.active === 1,
    createdAt: row.created_at,
  };
}

export function listProducts(db: Database, opts: { activeOnly?: boolean } = {}): Product[] {
  const sql = opts.activeOnly
    ? "SELECT * FROM products WHERE active = 1 ORDER BY id"
    : "SELECT * FROM products ORDER BY id";
  return all<ProductRow>(db, sql).map(toProduct);
}

export function addProduct(
  db: Database,
  input: { name: string; blurb: string; link?: string | null; tags?: string[] },
): Product {
  const tags = JSON.stringify(input.tags ?? []);
  const row = one<ProductRow>(
    db,
    "INSERT INTO products (name, blurb, link, tags) VALUES (?, ?, ?, ?) RETURNING *",
    input.name,
    input.blurb,
    input.link ?? null,
    tags,
  );
  if (!row) throw new Error(`failed to insert product ${input.name}`);
  return toProduct(row);
}

export function removeProduct(db: Database, name: string): boolean {
  return execute(db, "DELETE FROM products WHERE name = ?", name).changes > 0;
}

export function setProductActive(db: Database, name: string, active: boolean): boolean {
  return (
    execute(db, "UPDATE products SET active = ? WHERE name = ?", active ? 1 : 0, name).changes > 0
  );
}

/** Renders the catalog as a compact listing for the model's instructions. */
export function catalogText(db: Database, opts: { activeOnly?: boolean } = {}): string {
  const products = listProducts(db, opts);
  if (products.length === 0) return "(no products in the catalog yet)";
  return products
    .map((p) => {
      const link = p.link ? ` — ${p.link}` : "";
      const tags = p.tags.length > 0 ? ` [topics: ${p.tags.join(", ")}]` : "";
      return `[${p.id}] ${p.name} — ${p.blurb}${link}${tags}`;
    })
    .join("\n");
}
