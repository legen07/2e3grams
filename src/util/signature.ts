/**
 * Appends the configured attribution footer to a reply, so every message the
 * account posts is visibly signed by the bot. One deterministic place — never
 * left to the model, which would forget or rephrase it.
 *
 * An empty signature disables the footer, and a reply that already ends with
 * it is left alone, so nothing can ever stack two footers on one message.
 */
export function appendSignature(text: string, signature: string): string {
  const footer = signature.trim();
  if (!footer) return text;
  const body = text.replace(/\s+$/, "");
  if (!body || body.endsWith(footer)) return text;
  return `${body}\n${footer}`;
}

/**
 * Locates the footer in a signed reply so a client can render it distinctly:
 * the pipeline marks it monospace, which Telegram turns into tap-to-copy text.
 * Returns null when the reply carries no footer.
 */
export function signatureSpan(
  text: string,
  signature: string,
): { offset: number; length: number } | null {
  const footer = signature.trim();
  if (!footer || !text.endsWith(footer)) return null;
  return { offset: text.length - footer.length, length: footer.length };
}
