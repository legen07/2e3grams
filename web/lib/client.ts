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

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new ApiError(body.error ?? `request failed: ${res.status}`);
  return body;
}

export function fmtTime(ts: number): string {
  return new Date(ts).toISOString().slice(11, 19);
}
