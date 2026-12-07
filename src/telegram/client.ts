import { TelegramClient } from "teleproto";
import { StoreSession } from "teleproto/sessions";
import type { AppConfig } from "../config.ts";
import { log } from "../logger.ts";

/**
 * Creates an MTProto client logged in as a real user account.
 *
 * The first run prompts for phone number and the SMS code. When the account
 * has 2FA enabled, the password is read from `TG_PASSWRD` when set and
 * prompted for otherwise. teleproto retries the password callback after a
 * rejected attempt, so an env password that Telegram rejects falls back to
 * the interactive prompt instead of retrying the same value forever.
 *
 * `StoreSession` persists the auth key under SESSION_DIR, so every later run
 * skips the prompts entirely.
 */
export async function connectClient(config: AppConfig): Promise<TelegramClient> {
  const session = new StoreSession(config.SESSION_DIR);
  const client = new TelegramClient(session, config.TG_API_ID, config.TG_API_HASH, {
    connectionRetries: 5,
  });

  let envPasswordTried = false;
  const readPassword = (hint?: string): string => {
    if (config.TG_PASSWRD && !envPasswordTried) {
      envPasswordTried = true;
      return config.TG_PASSWRD;
    }
    const label = hint
      ? `2FA password (hint: ${hint})`
      : "2FA password (leave empty if you have none)";
    return prompt(`${label}: `) ?? "";
  };

  await client.start({
    phoneNumber: async () =>
      prompt("Phone number (international format, e.g. +233244000111): ", config.TG_PHONE) ?? "",
    phoneCode: async () => prompt("Code from Telegram: ") ?? "",
    password: async (hint?: string) => readPassword(hint),
    onError: async (err) => {
      log.error("login error", err);
      return false;
    },
  });

  return client;
}
