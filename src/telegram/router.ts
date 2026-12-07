import { NewMessage, type NewMessageEvent } from "teleproto/events";
import type { TelegramClient } from "teleproto";
import { onNewMessage } from "../engine/pipeline.ts";
import { log } from "../logger.ts";
import type { Runtime } from "../runtime.ts";

/**
 * Registers the update handlers. Only incoming messages reach the pipeline —
 * everything else (edits, deletions, callbacks) is a v0.2 concern.
 */
export function registerHandlers(client: TelegramClient, rt: Runtime): void {
  client.addEventHandler(
    async (event: NewMessageEvent) => {
      // Helps the operator discover chat ids: run with LOG_LEVEL=debug and watch.
      log.debug("incoming", { chat: event.message.chatId?.toString(), id: event.message.id });

      try {
        await onNewMessage(event, rt);
      } catch (err) {
        log.error("handler failed", err);
      }
    },
    new NewMessage({ incoming: true }),
  );

  log.info("listening for new messages in watched groups");
}
