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
 * (AI_FAST_BASE_URL, see src/config.ts). Set PORT/HOST in .env to move it;
 * every knob the proxy understands (PROXY_API_KEY, CHATJIMMY_TOP_K,
 * MODELS_CACHE_TTL_MS, ...) is read from the environment, so the root .env
 * configures this process too. `bun run start:all` starts it alongside the bot.
 */
import { CHATJIMMY_PROXY_HOST, CHATJIMMY_PROXY_PORT } from "../src/config.ts";

process.env.HOST ??= CHATJIMMY_PROXY_HOST;
process.env.PORT ??= String(CHATJIMMY_PROXY_PORT);

// The vendored server is plain JavaScript with no type declarations and no
// exports — importing it is side-effect only: it binds its port and serves.
// @ts-expect-error TS7016 — no declaration file for the vendored server.js
await import("../chatjimmy-ai-openai-proxy/src/server.js");
