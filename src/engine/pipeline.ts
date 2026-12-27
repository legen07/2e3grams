import { Api } from "teleproto";
import { FloodWaitError } from "teleproto/errors";
import type { NewMessageEvent } from "teleproto/events";
import { catalogText } from "../db/products.ts";
import { findGroup } from "../db/groups.ts";
import { recentMemory, remember } from "../db/memory.ts";
import type { ResearchNote } from "../db/research.ts";
import { planEngagement, type EngagementPlan } from "../ai/brain.ts";
import { buildInstructions } from "../ai/persona.ts";
import { budgetFrom, think } from "../research/loop.ts";
import { log } from "../logger.ts";
import type { Runtime } from "../runtime.ts";
import { appendSignature, signatureSpan, splitSignature } from "../util/signature.ts";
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

/** Shortens long bodies and collapses whitespace so log lines stay greppable. */
function preview(text: string, max = 80): string {
  const single = text.replace(/\s+/g, " ").trim();
  return single.length > max ? `${single.slice(0, max - 1)}…` : single;
}

/**
 * The full engagement plan — the whole decision the model made, including the
 * draft reply and the claims it flagged for research. Logged at `debug` only:
 * `info` carries the outcome, `debug` carries the thinking behind it.
 */
export function planDetail(chat: string, plan: EngagementPlan, stage: "plan" | "grounded") {
  log.debug(stage === "grounded" ? "grounded engagement plan" : "engagement plan", {
    chat,
    action: plan.action,
    shouldEngage: plan.shouldEngage,
    rationale: plan.rationale,
    needsResearch: plan.needsResearch,
    focus: plan.focus,
    reaction: plan.reaction,
    productId: plan.productId,
    replyText: plan.replyText,
  });
}

/** Builds the footer entities: italic lead-in plus monospace, tap-to-copy handle. */
function footerEntities(text: string, signature: string): Api.TypeMessageEntity[] | undefined {
  const span = signatureSpan(text, signature);
  if (!span) return undefined;
  const { lead, handle } = splitSignature(signature);
  return [
    ...(lead ? [new Api.MessageEntityItalic({ offset: span.offset, length: lead.length })] : []),
    new Api.MessageEntityCode({ offset: span.offset + lead.length, length: handle.length }),
  ];
}

/**
 * Handles one incoming message in a watched group:
 * filter → remember → guardrail → plan → [think: verify claims on the web → re-plan] → human-like delay → act.
 *
 * Every step that applies to a watched group logs at `info`, so the operator
 * sees all of its activity at the default level — no need to drop to `debug`,
 * which also prints every unwatched chat (that path is kept for chat-id
 * discovery in the router).
 */
export async function onNewMessage(event: NewMessageEvent, rt: Runtime): Promise<void> {
  const message = event.message;

  // Never react to anything the account itself sends (from any of its sessions).
  if (message.out) return;

  const chatId = message.chatId?.toString();
  if (!chatId) return;

  // Groups the operator did not select stay silent at this level.
  const group = findGroup(rt.db, chatId);
  if (!group || !group.active) return;

  const label = group.title ?? group.chatId;
  const sender = describeSender(message.sender);

  // v0.1 handles text only — media, stickers and service messages are ignored.
  const text = message.message?.trim();
  if (!text) {
    log.info("ignored non-text", { chat: label, from: sender.name });
    return;
  }
  if (sender.isBot) {
    log.info("ignored bot", { chat: label, from: sender.name });
    return;
  }

  log.info("incoming", { chat: label, from: sender.name, text: preview(text) });

  remember(rt.db, chatId, "user", text, sender.name);

  const verdict = rt.guardrail.check(chatId);
  if (!verdict.allowed) {
    log.info("skipping", { chat: label, from: sender.name, reason: verdict.reason });
    return;
  }

  const history = recentMemory(rt.db, chatId, HISTORY_LIMIT);
  const instructions = buildInstructions({
    catalog: catalogText(rt.db),
    groupPersona: group.persona,
  });

  let plan;
  try {
    plan = await planEngagement({ model: rt.model, instructions, history });
  } catch (err) {
    log.error("planning failed", { chat: label, error: String(err) });
    return;
  }
  planDetail(label, plan, "plan");

  // Claim-bearing messages get re-planned once the thinking loop has checked
  // them against the live web, so the reply lands on current facts.
  if (rt.config.RESEARCH_ENABLED && plan.needsResearch && plan.focus.length > 0) {
    let notes: ResearchNote[] = [];
    try {
      const research = await think({
        db: rt.db,
        chatId,
        focus: plan.focus,
        model: rt.fastModel,
        history,
        budget: budgetFrom(rt.config),
      });
      notes = research.notes;
    } catch (err) {
      log.error("research failed", { chat: label, error: String(err) });
    }

    if (notes.length > 0) {
      try {
        const grounded = await planEngagement({
          model: rt.model,
          instructions: buildInstructions({
            catalog: catalogText(rt.db),
            groupPersona: group.persona,
            notes,
          }),
          history,
        });
        log.info("grounded by research", {
          chat: label,
          focus: plan.focus,
          notes: notes.length,
          before: plan.action,
          after: grounded.action,
        });
        planDetail(label, grounded, "grounded");
        plan = grounded;
      } catch (err) {
        log.error("re-planning failed", { chat: label, error: String(err) });
      }
    }
  }

  const wantsReply = plan.action === "reply" || plan.action === "reply_and_react";
  const wantsReact = plan.action === "react" || plan.action === "reply_and_react";

  if (!plan.shouldEngage || plan.action === "ignore" || (!wantsReply && !wantsReact)) {
    log.info("staying quiet", { chat: label, from: sender.name, why: plan.rationale });
    return;
  }
  if (wantsReply && !plan.replyText.trim()) {
    log.info("model picked reply but produced no text", { chat: label, from: sender.name });
    return;
  }

  // The footer is stamped on at send time, so the attribution is always
  // identical and can never be dropped or reworded by the model.
  const replyText = appendSignature(plan.replyText, rt.config.REPLY_SIGNATURE);
  // Italic lead-in, monospace handle: explicit entities also skip markdown
  // parsing of the body.
  const formattingEntities = footerEntities(replyText, rt.config.REPLY_SIGNATURE);

  // Land the action at a human-looking offset, not the instant a message arrives.
  await humanDelay(rt.config.MIN_DELAY_MS, rt.config.MAX_DELAY_MS);

  if (wantsReply) {
    const sent = await sendWithRetry(() =>
      message.reply({ message: replyText, linkPreview: false, formattingEntities }),
    );
    if (sent) {
      remember(rt.db, chatId, "assistant", replyText, "me");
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
      log.info("reacted", { chat: label, from: sender.name, reaction: plan.reaction });
    }
  }
}
