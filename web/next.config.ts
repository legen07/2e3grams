import type { NextConfig } from "next";
import { resolve } from "node:path";

// The bot's source lives one directory up (../src). Making it part of
// Turbopack's root lets server routes import the shared Zod schema and the
// SQLite layer directly — one source of truth for settings and storage.
const repoRoot = resolve(process.cwd(), "..");

const config: NextConfig = {
  reactStrictMode: true,
  experimental: { externalDir: true },
  turbopack: { root: repoRoot },
};

export default config;
