import { TelegramClient } from "teleproto";
import { StoreSession } from "teleproto/sessions";
import type { AppConfig } from "../config.ts";
import { log } from "../logger.ts";

/**
 * Creates an MTProto client logged in as a real user account.
 *
 * The first run prompts for phone number, the SMS code and (if enabled) the
 * 2FA password. `StoreSession` persists the auth key under SESSION_DIR, so
 * every later run skips the prompts entirely.
 */
export async function connectClient(config: AppConfig): Promise<TelegramClient> {
  const session = new StoreSession(config.SESSION_DIR);
  const client = new TelegramClient(session, config.TG_API_ID, config.TG_API_HASH, {
    connectionRetries: 5,
  });

  await client.start({
    phoneNumber: async () =>
      prompt("Phone number (international format, e.g. +233244000111): ", config.TG_PHONE) ?? "",
    phoneCode: async () => prompt("Code from Telegram: ") ?? "",
    password: async () => prompt("2FA password (leave empty if you have none): ") ?? "",
    onError: async (err) => {
      log.error("login error", err);
      return false;
    },
  });

  return client;
}
