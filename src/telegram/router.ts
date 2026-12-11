import { NewMessage, type NewMessageEvent } from "teleproto/events";
import type { TelegramClient } from "teleproto";
import { onNewMessage } from "../engine/pipeline.ts";
import { AnaloguePause } from "../engine/pause.ts";
import { log } from "../logger.ts";
import type { Runtime } from "../runtime.ts";

/**
 * Registers the update handlers. Only incoming messages reach the pipeline —
 * everything else (edits, deletions, callbacks) is a v0.2 concern.
 *
 * The listener is gated by a global pause armed by every incoming message:
 * while the window is open, later arrivals are dropped before they reach the
 * pipeline. Telegram redelivers the same update several times (gap recovery,
 * reconnect catch-up, container re-sends), and without the gate each copy
 * would be processed and answered. Work in flight when the pause arms is never
 * interrupted — only new runs are held back.
 */
export function registerHandlers(client: TelegramClient, rt: Runtime): void {
  const pause = new AnaloguePause(rt.config.LISTENER_PAUSE_MS);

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
