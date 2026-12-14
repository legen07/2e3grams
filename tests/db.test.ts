import { test, expect } from "bun:test";
import type { SqlDb } from "../src/db/driver.ts";
import { all, execute, openDb } from "../src/db/client.ts";
import { addGroup, findGroup, listGroups, removeGroup, setGroupActive } from "../src/db/groups.ts";
import {
  addProduct,
  catalogText,
  listProducts,
  removeProduct,
  setProductActive,
} from "../src/db/products.ts";
import { forgetChat, recentMemory, remember } from "../src/db/memory.ts";

function freshDb(): SqlDb {
  return openDb(":memory:");
}

test("migrations create every table", () => {
  const db = freshDb();
  const tables = all<{ name: string }>(
    db,
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  ).map((row) => row.name);
  expect(tables).toContain("watched_groups");
  expect(tables).toContain("products");
  expect(tables).toContain("memory");
  expect(tables).toContain("action_log");
  expect(tables).toContain("research_notes");
  expect(tables).toContain("schema_version");
});

test("watched groups round-trip", () => {
  const db = freshDb();
  const group = addGroup(db, "-1001234567890", "Baking fans", "home bakers");
  expect(group.chatId).toBe("-1001234567890");
  expect(group.active).toBe(true);

  expect(findGroup(db, "-1001234567890")?.persona).toBe("home bakers");
  expect(listGroups(db, { activeOnly: true })).toHaveLength(1);

  expect(setGroupActive(db, "-1001234567890", false)).toBe(true);
  expect(listGroups(db, { activeOnly: true })).toHaveLength(0);

  expect(removeGroup(db, "-1001234567890")).toBe(true);
  expect(removeGroup(db, "-1001234567890")).toBe(false);
});

test("products keep their tags and render into the catalog", () => {
  const db = freshDb();
  const product = addProduct(db, {
    name: "2e3 Grinder",
    blurb: "the last coffee grinder you will buy",
    link: "https://example.com/g",
    tags: ["coffee", "gear"],
  });
  expect(product.tags).toEqual(["coffee", "gear"]);
  expect(listProducts(db, { activeOnly: true })).toHaveLength(1);

  const catalog = catalogText(db);
  expect(catalog).toContain("[1] 2e3 Grinder");
  expect(catalog).toContain("https://example.com/g");
  expect(catalog).toContain("topics: coffee, gear");

  expect(setProductActive(db, "2e3 Grinder", false)).toBe(true);
  expect(listProducts(db, { activeOnly: true })).toHaveLength(0);
  expect(catalogText(db, { activeOnly: true })).toBe("(no products in the catalog yet)");

  expect(removeProduct(db, "2e3 Grinder")).toBe(true);
});

test("malformed tags in the db degrade to an empty list", () => {
  const db = freshDb();
  execute(db, "INSERT INTO products (name, blurb, tags) VALUES (?, ?, ?)", "x", "y", "{oops");
  const product = listProducts(db)[0];
  expect(product?.tags).toEqual([]);
});

test("memory comes back oldest-first with authors attached", () => {
  const db = freshDb();
  remember(db, "-1", "user", "first", "@alice");
  remember(db, "-1", "assistant", "second");
  const entries = recentMemory(db, "-1");
  expect(entries.map((entry) => entry.content)).toEqual(["first", "second"]);
  expect(entries[0]?.author).toBe("@alice");
  expect(entries[1]?.author).toBeNull();
  expect(forgetChat(db, "-1")).toBe(2);
});
