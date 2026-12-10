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
  return `${body}\n\n${footer}`;
}

/**
 * Locates the footer in a signed reply so a client can format it distinctly:
 * the pipeline renders it in two parts (see splitSignature). Returns null
 * when the reply carries no footer.
 */
export function signatureSpan(
  text: string,
  signature: string,
): { offset: number; length: number } | null {
  const footer = signature.trim();
  if (!footer || !text.endsWith(footer)) return null;
  return { offset: text.length - footer.length, length: footer.length };
}

/**
 * Splits the footer into its lead-in and handle: the last whitespace-separated
 * token is the handle ("eli_aibot" — rendered monospace, which Telegram makes
 * tap-to-copy), the text before it the lead-in ("AI response by " — rendered
 * italic). A single-token footer has no lead-in, so the whole thing is mono.
 */
export function splitSignature(signature: string): { lead: string; handle: string } {
  const footer = signature.trim();
  const cut = footer.lastIndexOf(" ");
  return cut === -1
    ? { lead: "", handle: footer }
    : { lead: footer.slice(0, cut + 1), handle: footer.slice(cut + 1) };
}
