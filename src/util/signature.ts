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
