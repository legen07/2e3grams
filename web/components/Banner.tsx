"use client";

interface Props {
  keys: string[];
  onDismiss: () => void;
}

export function Banner({ keys, onDismiss }: Props) {
  if (keys.length === 0) return null;
  return (
    <div className="banner">
      <span>
        <b>Restart required.</b> {keys.join(", ")} written to <code>cordis.yml</code> — the bot
        reads its config once at startup.
      </span>
      <button className="btn ghost small" onClick={onDismiss}>
        Acknowledge
      </button>
    </div>
  );
}
