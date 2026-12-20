/**
 * Message-id deduplication gate.
 *
 * Telegram does not deliver an update once: gap recovery, reconnect catch-up
 * and container re-sends all push the same message through again, and every
 * copy used to run the full pipeline — so one incoming message could be
 * answered two, three, five times. The gate fixes that at the door. The first
 * delivery of a message claims it; every later delivery of the same message is
 * rejected before anything runs, so each message is handled exactly once.
 *
 * Message ids are unique per chat, not globally: id 42 in one group and id 42
 * in another are unrelated messages. The key is therefore the pair
 * (chatId, messageId) — matching on the bare id would let one group's message
 * silence another group's.
 *
 * Claims live in memory only, on purpose. Every redelivery path this gate
 * exists to absorb happens inside one running session; a restarted client
 * resumes from its persisted update state and only receives updates it never
 * saw. The bookkeeping is bounded too: once the capacity is reached the oldest
 * claim is evicted to make room, so a long-running process keeps a flat
 * footprint no matter how many messages pass through.
 */

/** How many distinct messages the gate remembers by default. */
const DEFAULT_CAPACITY = 10_000;

export class MessageDedup {
  /** Insertion-ordered, so the first key is always the oldest claim. */
  private readonly seen = new Map<string, true>();

  /**
   * @param capacity How many distinct messages stay remembered. Once the cap
   *   is reached the oldest claim is evicted — redeliveries land seconds to
   *   minutes after the original, so anything old enough to be evicted is long
   *   past ever being sent again.
   */
  constructor(private readonly capacity: number = DEFAULT_CAPACITY) {}

  /**
   * Claims one message. Returns `true` when this is the first claim — the
   * caller may handle the message. Returns `false` for every later claim of
   * the same message — the caller must `return` immediately, so the message is
   * never handled (or answered) twice.
   */
  claim(chatId: string, messageId: number): boolean {
    const key = `${chatId}:${messageId}`;
    if (this.seen.has(key)) return false;

    if (this.seen.size >= this.capacity) {
      const oldest = this.seen.keys().next().value as string | undefined;
      if (oldest !== undefined) this.seen.delete(oldest);
    }
    this.seen.set(key, true);
    return true;
  }

  /** How many distinct messages are currently remembered. */
  get size(): number {
    return this.seen.size;
  }
}
