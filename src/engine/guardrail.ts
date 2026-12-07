import type { Database } from "bun:sqlite";
import { actionsSince, lastActionAt, logAction, type ActionKind } from "../db/metrics.ts";

export interface GuardrailLimits {
  maxPerHour: number;
  maxPerDay: number;
  cooldownMs: number;
}

export interface GuardrailVerdict {
  allowed: boolean;
  reason?: string;
}

/**
 * Per-chat safety limits written to the action log. Every decision the account
 * takes is counted, so the caps are enforced on real activity, not guesses.
 */
export class Guardrail {
  constructor(
    private readonly db: Database,
    private readonly limits: GuardrailLimits,
  ) {}

  check(chatId: string, now: number = Date.now()): GuardrailVerdict {
    const hour = actionsSince(this.db, chatId, now - 3_600_000);
    if (hour >= this.limits.maxPerHour) {
      return { allowed: false, reason: `hourly cap reached (${hour}/${this.limits.maxPerHour})` };
    }

    const day = actionsSince(this.db, chatId, now - 86_400_000);
    if (day >= this.limits.maxPerDay) {
      return { allowed: false, reason: `daily cap reached (${day}/${this.limits.maxPerDay})` };
    }

    const last = lastActionAt(this.db, chatId);
    if (last !== null && now - last < this.limits.cooldownMs) {
      const waitSeconds = Math.ceil((this.limits.cooldownMs - (now - last)) / 1000);
      return { allowed: false, reason: `cooling down for ~${waitSeconds}s` };
    }

    return { allowed: true };
  }

  note(chatId: string, action: ActionKind, messageId: number | null = null): void {
    logAction(this.db, chatId, action, messageId);
  }
}
