#!/usr/bin/env bun
/**
 * `bun run proxy` — run the chatjimmy OpenAI proxy bundled with 2e3grams.
 *
 * The vendored fork lives in chatjimmy-ai-openai-proxy/ (upstream:
 * sherman-yang/chatjimmy-ai-openai-proxy). It is a plain Node HTTP server with
 * no dependencies, so Bun runs it directly: `POST /v1/chat/completions` and
 * `GET /v1/models` map chatjimmy.ai onto the OpenAI schema.
 *
 * It binds to 127.0.0.1:3001 by default — localhost only, one port above the
 * control panel's :3000 — and the fast model points at it out of the box
 * (ai.fast_base_url, see src/config.ts). The proxy section of cordis.yml
 * configures it: proxy.host, proxy.port and every knob the vendored server
 * understands (api_key, top_k, models_cache_ttl_ms, …). Explicit environment
 * variables on the command line still win; the compiled defaults stay last.
 * `bun run start:all` starts it alongside the bot.
 */
import { PROXY_FIELDS, readConfigSection } from "../src/configfile.ts";
import { CHATJIMMY_PROXY_HOST, CHATJIMMY_PROXY_PORT, migrateLegacyDotEnv } from "../src/config.ts";

migrateLegacyDotEnv();

const proxy = readConfigSection("proxy");
for (const [field, value] of Object.entries(proxy)) {
  const envName = PROXY_FIELDS[field];
  if (envName === undefined || value === "") continue;
  process.env[envName] ??= String(value);
}

process.env.HOST ??= CHATJIMMY_PROXY_HOST;
process.env.PORT ??= String(CHATJIMMY_PROXY_PORT);

// The vendored server is plain JavaScript with no type declarations and no
// exports — importing it is side-effect only: it binds its port and serves.
// @ts-expect-error TS7016 — no declaration file for the vendored server.js
await import("../chatjimmy-ai-openai-proxy/src/server.js");
