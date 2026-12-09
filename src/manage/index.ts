import type { Database } from "bun:sqlite";
import { addGroup, listGroups, removeGroup, setGroupActive } from "../db/groups.ts";
import { addProduct, listProducts, removeProduct, setProductActive } from "../db/products.ts";
import { forgetResearch, researchStats } from "../db/research.ts";
import { openDb } from "../db/client.ts";
import { loadDbConfig } from "../config.ts";
import { setLogLevel } from "../logger.ts";

const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const RESET = "\x1b[0m";

function ask(question: string): string {
  return (prompt(`${BOLD}?${RESET} ${question}`) ?? "").trim();
}

function choose(title: string, options: string[]): string | null {
  console.log(`\n${BOLD}${title}${RESET}`);
  options.forEach((option, index) => console.log(`  ${index + 1}) ${option}`));

  const answer = prompt(`${BOLD}?${RESET} 1-${options.length} > `) ?? "";
  const index = Number.parseInt(answer.trim(), 10) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= options.length) return null;
  return options[index] ?? null;
}

const ON = `${GREEN}on${RESET}`;
const OFF = `${DIM}off${RESET}`;

function showGroups(db: Database): void {
  const groups = listGroups(db);
  if (groups.length === 0) {
    console.log(`${DIM}(no watched groups yet — add one)${RESET}`);
    return;
  }
  for (const g of groups) {
    const state = g.active ? ON : OFF;
    const persona = g.persona ? `${DIM} · ${g.persona}${RESET}` : "";
    console.log(`  ${g.chatId}  ${state}  ${g.title ?? "(untitled)"}${persona}`);
  }
}

function showProducts(db: Database): void {
  const products = listProducts(db);
  if (products.length === 0) {
    console.log(`${DIM}(no products yet — add one)${RESET}`);
    return;
  }
  for (const p of products) {
    const state = p.active ? ON : OFF;
    const tags = p.tags.length > 0 ? ` ${DIM}[${p.tags.join(", ")}]${RESET}` : "";
    const link = p.link ? ` ${DIM}${p.link}${RESET}` : "";
    console.log(`  [${p.id}] ${p.name}  ${state}${tags}${link}\n      ${p.blurb}`);
  }
}

async function groupsMenu(db: Database): Promise<void> {
  const action = await choose("Watched groups", [
    "List",
    "Add",
    "Remove",
    "Pause / resume",
    "Back",
  ]);
  if (!action || action === "Back") return;

  if (action === "List") {
    showGroups(db);
    return;
  }

  if (action === "Add") {
    const chatId = ask("Telegram chat id (e.g. -1001234567890):");
    if (!chatId) return console.log(`${DIM}cancelled${RESET}`);
    const title = ask("Title (optional):");
    const persona = ask("Group focus / persona hint (optional):");
    const group = addGroup(db, chatId, title || null, persona || null);
    console.log(`${GREEN}✔${RESET} now watching ${group.title ?? group.chatId}`);
    return;
  }

  if (action === "Remove") {
    const chatId = ask("Chat id to stop watching:");
    if (!chatId) return;
    console.log(
      removeGroup(db, chatId) ? `${GREEN}✔${RESET} removed ${chatId}` : `${RED}✖${RESET} not found`,
    );
    return;
  }

  if (action === "Pause / resume") {
    const chatId = ask("Chat id to toggle:");
    if (!chatId) return;
    const group = listGroups(db).find((g) => g.chatId === chatId);
    if (!group) return console.log(`${RED}✖${RESET} not found`);
    setGroupActive(db, chatId, !group.active);
    console.log(`${GREEN}✔${RESET} ${chatId} is now ${!group.active ? ON : OFF}`);
  }
}

async function productsMenu(db: Database): Promise<void> {
  const action = await choose("Products", ["List", "Add", "Remove", "Pause / resume", "Back"]);
  if (!action || action === "Back") return;

  if (action === "List") {
    showProducts(db);
    return;
  }

  if (action === "Add") {
    const name = ask("Product name:");
    if (!name) return console.log(`${DIM}cancelled${RESET}`);
    const blurb = ask("Short pitch (what problem it solves):");
    if (!blurb) return console.log(`${DIM}need a blurb${RESET}`);
    const link = ask("Link (optional):");
    const tags = ask("Topic tags, comma separated (optional):");
    const product = addProduct(db, {
      name,
      blurb,
      link: link || null,
      tags: tags
        ? tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
    });
    console.log(`${GREEN}✔${RESET} added product [${product.id}] ${product.name}`);
    return;
  }

  if (action === "Remove") {
    const name = ask("Product name to remove:");
    if (!name) return;
    console.log(
      removeProduct(db, name) ? `${GREEN}✔${RESET} removed ${name}` : `${RED}✖${RESET} not found`,
    );
    return;
  }

  if (action === "Pause / resume") {
    const name = ask("Product name to toggle:");
    if (!name) return;
    const product = listProducts(db).find((p) => p.name === name);
    if (!product) return console.log(`${RED}✖${RESET} not found`);
    setProductActive(db, name, !product.active);
    console.log(`${GREEN}✔${RESET} ${name} is now ${!product.active ? ON : OFF}`);
  }
}

async function researchMenu(db: Database): Promise<void> {
  const action = await choose("Research notes", ["List groups", "Clear a group", "Back"]);
  if (!action || action === "Back") return;

  if (action === "List groups") {
    const stats = researchStats(db);
    if (stats.length === 0) {
      console.log(`${DIM}(no research notes yet — the thinking loop stores them here)${RESET}`);
      return;
    }
    for (const stats_row of stats) {
      const latest = stats_row.latest ? new Date(stats_row.latest).toISOString().slice(0, 16) : "?";
      console.log(`  ${stats_row.chatId}  ${stats_row.total} notes  last ${latest}`);
    }
    return;
  }

  if (action === "Clear a group") {
    const chatId = ask("Chat id to clear:");
    if (!chatId) return;
    console.log(
      forgetResearch(db, chatId) > 0
        ? `${GREEN}✔${RESET} cleared ${chatId}`
        : `${RED}✖${RESET} no notes for ${chatId}`,
    );
  }
}

async function main(): Promise<void> {
  const config = loadDbConfig();
  setLogLevel(config.LOG_LEVEL);
  const db = openDb(config.DB_PATH);

  console.log(`${BOLD}2e3grams manager${RESET} ${DIM}db: ${config.DB_PATH}${RESET}`);

  for (;;) {
    const action = await choose("Main menu", [
      "Watched groups",
      "Products",
      "Research notes",
      "Quit",
    ]);
    if (!action || action === "Quit") break;
    if (action === "Watched groups") await groupsMenu(db);
    if (action === "Products") await productsMenu(db);
    if (action === "Research notes") await researchMenu(db);
  }

  db.close();
  console.log(`${DIM}bye${RESET}`);
}

await main();
