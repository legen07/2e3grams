/** Browser-side types and fetch helpers. Mirrors the /api responses. */

export interface KnobView {
  key: string;
  label: string;
  kind: string;
  unit?: string;
  description: string;
  value: string;
  default: string;
  sensitive: boolean;
  note?: string;
  enumValues?: string[];
  min?: number;
  max?: number;
  step?: number;
}

export interface CategoryView {
  id: string;
  label: string;
  group: string;
  knobs: KnobView[];
}

export interface LogLine {
  ts: string;
  level: "DEBUG" | "INFO" | "WARN" | "ERROR";
  message: string;
}

export interface ActionRow {
  chat_id: string;
  action: string;
  message_id: number | null;
  ts: number;
}

export interface LogFileStatus {
  path: string | null;
  lines: LogLine[];
  size: number | null;
  mtime: number | null;
  enabled: boolean;
}

export interface LogsPayload {
  log: LogFileStatus;
  actions: ActionRow[];
  stats: {
    actionsToday: number;
    groups: number;
    researchNotes: number;
    lastEvent: string | null;
  };
}

export interface WatchedGroup {
  id: number;
  chatId: string;
  title: string | null;
  active: boolean;
  persona: string | null;
  createdAt: string;
}

export interface TelegramGroup {
  chatId: string;
  title: string | null;
  username: string | null;
  type: "group" | "supergroup" | "channel" | "user" | "unknown";
  isGroup: boolean;
  isChannel: boolean;
  unreadCount: number;
  participantsCount: number | null;
}

export interface Product {
  id: number;
  name: string;
  blurb: string;
  link: string | null;
  tags: string[];
  active: boolean;
  createdAt: string;
}

export interface ResearchStat {
  chatId: string;
  total: number;
  latest: number | null;
}

export class ApiError extends Error {}

/** Hard deadline for panel API calls. Everything is localhost, so 10s is
 *  generous; without it a hung request leaves the spinner spinning forever
 *  (audit #39/#56). */
const API_TIMEOUT_MS = 10_000;

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(
    (init?.method ?? "GET").toUpperCase(),
  );
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (isMutating) {
    const match = document.cookie.match(/(?:^|; )\s*2e3grams_csrf=([^;]*)/);
    if (match) headers["X-CSRF-Token"] = match[1];
  }
  const res = await fetch(path, {
    ...init,
    headers: { ...headers, ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });

  // Session expired or never established — send the operator to the login page
  // so they can sign in instead of seeing a silent failure.
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      window.location.href = `/login?from=${encodeURIComponent(
        window.location.pathname + window.location.search,
      )}`;
    }
    throw new ApiError("authentication required");
  }

  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new ApiError(body.error ?? `request failed: ${res.status}`);
  return body;
}

export function fmtTime(ts: number): string {
  return new Date(ts).toISOString().slice(11, 19);
}
