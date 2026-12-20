import { NewMessage, type NewMessageEvent } from "teleproto/events";
import type { TelegramClient } from "teleproto";
import { onNewMessage } from "../engine/pipeline.ts";
import { MessageDedup } from "../engine/dedup.ts";
import { AnaloguePause } from "../engine/pause.ts";
import { log } from "../logger.ts";
import type { Runtime } from "../runtime.ts";

/**
 * Registers the update handlers. Only incoming messages reach the pipeline —
 * everything else (edits, deletions, callbacks) is a v0.2 concern.
 *
 * Two gates sit in front of the pipeline, both there because Telegram delivers
 * the same update several times (gap recovery, reconnect catch-up, container
 * re-sends):
 *
 * 1. The dedup gate claims every accepted message by (chatId, messageId). A
 *    redelivered copy — minutes later, after the pause window has closed — is
 *    dropped before the pipeline, so one message can never be answered twice.
 * 2. The global pause, armed by every accepted message, additionally drops all
 *    later arrivals for a bounded window.
 *
 * A message dropped by the pause was never handled, so it is not claimed: if
 * Telegram redelivers it after the window, it is still handled exactly once.
 * Work in flight when a gate trips is never interrupted — only new runs are
 * held back.
 */
export function registerHandlers(client: TelegramClient, rt: Runtime): void {
  const pause = new AnaloguePause(rt.config.LISTENER_PAUSE_MS);
  const dedup = new MessageDedup();

  client.addEventHandler(
    async (event: NewMessageEvent) => {
      // Helps the operator discover chat ids: run with LOG_LEVEL=debug and watch.
      log.debug("incoming", { chat: event.message.chatId?.toString(), id: event.message.id });

      if (pause.paused) {
        log.info("listener paused — skipping message", {
          chat: event.message.chatId?.toString(),
          remaining: `${Math.round(pause.remainingMs / 1000)}s`,
        });
        return;
      }

      // Claim before anything else runs: a redelivered copy must not reach the
      // pipeline (and must not re-arm the pause either).
      const chatId = event.message.chatId?.toString();
      if (chatId && !dedup.claim(chatId, event.message.id)) {
        log.info("duplicate message — skipping", { chat: chatId, id: event.message.id });
        return;
      }

      const ms = pause.arm();
      log.info("listener paused", { for: `${Math.round(ms / 1000)}s` });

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
