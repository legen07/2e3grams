import { FloodWaitError } from "teleproto/errors";
import type { NewMessageEvent } from "teleproto/events";
import { catalogText } from "../db/products.ts";
import { findGroup } from "../db/groups.ts";
import { recentMemory, remember } from "../db/memory.ts";
import { planEngagement } from "../ai/brain.ts";
import { buildInstructions } from "../ai/persona.ts";
import { log } from "../logger.ts";
import type { Runtime } from "../runtime.ts";
import { humanDelay, sleep } from "../util/time.ts";

const HISTORY_LIMIT = 20;

type Sender = NonNullable<NewMessageEvent["message"]["sender"]>;

function describeSender(sender: Sender | undefined): { name: string; isBot: boolean } {
  if (!sender) return { name: "someone", isBot: false };
  const isBot = "bot" in sender && sender.bot === true;
  const username =
    "username" in sender && typeof sender.username === "string" ? sender.username : null;
  const title = "title" in sender && typeof sender.title === "string" ? sender.title : null;
  return { name: username ? `@${username}` : (title ?? "someone"), isBot };
}

/** Retries a send once after a FloodWait, then gives up for this message. */
async function sendWithRetry<T>(send: () => Promise<T>): Promise<T | undefined> {
  try {
    return await send();
  } catch (err) {
    if (err instanceof FloodWaitError && err.seconds > 0) {
      log.warn(`flood wait ${err.seconds}s — pausing before one retry`, { seconds: err.seconds });
      await sleep(err.seconds * 1000);
      try {
        return await send();
      } catch (retryErr) {
        log.error("retry failed", retryErr);
        return undefined;
      }
    }
    log.error("send failed", err);
    return undefined;
  }
}

/**
 * Handles one incoming message in a watched group:
 * filter → remember → guardrail → model plan → human-like delay → act.
 */
export async function onNewMessage(event: NewMessageEvent, rt: Runtime): Promise<void> {
  const message = event.message;

  // Never react to anything the account itself sends (from any of its sessions).
  if (message.out) return;
  // v0.1 handles text only — media, stickers and service messages are ignored.
  const text = message.message?.trim();
  if (!text) return;

  const chatId = message.chatId?.toString();
  if (!chatId) return;

  const group = findGroup(rt.db, chatId);
  if (!group || !group.active) return;

  const label = group.title ?? group.chatId;
  const sender = describeSender(message.sender);
  if (sender.isBot) return;

  remember(rt.db, chatId, "user", text, sender.name);

  const verdict = rt.guardrail.check(chatId);
  if (!verdict.allowed) {
    log.debug("skipping", { chat: label, reason: verdict.reason });
    return;
  }

  const history = recentMemory(rt.db, chatId, HISTORY_LIMIT);
  const instructions = buildInstructions({
    catalog: catalogText(rt.db),
    groupPersona: group.persona,
  });

  let plan;
  try {
    plan = await planEngagement({ model: rt.fastModel, instructions, history });
  } catch (err) {
    log.error("planning failed", { chat: label, error: String(err) });
    return;
  }

  const wantsReply = plan.action === "reply" || plan.action === "reply_and_react";
  const wantsReact = plan.action === "react" || plan.action === "reply_and_react";

  if (!plan.shouldEngage || plan.action === "ignore" || (!wantsReply && !wantsReact)) {
    log.debug("staying quiet", { chat: label, why: plan.rationale });
    return;
  }
  if (wantsReply && !plan.replyText.trim()) {
    log.debug("model picked reply but produced no text", { chat: label });
    return;
  }

  // Land the action at a human-looking offset, not the instant a message arrives.
  await humanDelay(rt.config.MIN_DELAY_MS, rt.config.MAX_DELAY_MS);

  if (wantsReply) {
    const sent = await sendWithRetry(() =>
      message.reply({ message: plan.replyText, linkPreview: false }),
    );
    if (sent) {
      remember(rt.db, chatId, "assistant", plan.replyText, "me");
      rt.guardrail.note(chatId, "reply", message.id);
      log.info("replied", { chat: label, product: plan.productId, action: plan.action });
    }
    return;
  }

  if (wantsReact && plan.reaction) {
    const reaction = plan.reaction;
    const sent = await sendWithRetry(() => message.react(reaction));
    if (sent) {
      rt.guardrail.note(chatId, "reaction", message.id);
      log.debug("reacted", { chat: label, reaction: plan.reaction });
    }
  }
}
