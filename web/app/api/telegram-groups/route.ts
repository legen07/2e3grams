import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { TelegramClient } from "teleproto";
import { StoreSession } from "teleproto/sessions";
import { readConfigFile } from "../../../lib/configfile.ts";
import { requireSession } from "../../../lib/auth.ts";

export const dynamic = "force-dynamic";

/** Shape returned to the client for each Telegram dialog (group/channel/user). */
export interface TelegramGroupRow {
  chatId: string;
  title: string | null;
  username: string | null;
  type: "group" | "supergroup";
  isGroup: boolean;
  isChannel: boolean;
  unreadCount: number;
  participantsCount: number | null;
}

function classify(dialog: {
  isGroup: boolean;
  isChannel: boolean;
  entity?: { megagroup?: boolean; username?: string } | null;
}): TelegramGroupRow["type"] {
  if (dialog.isChannel && dialog.entity?.megagroup) return "supergroup";
  return "group";
}

export async function GET(req: NextRequest) {
  const unauth = await requireSession(req);
  if (unauth) return unauth;
  const config = readConfigFile();
  const apiId = Number(config.TG_API_ID);
  const apiHash = String(config.TG_API_HASH ?? "");
  const sessionDir = String(config.SESSION_DIR ?? "") || "tg-session";

  if (!apiId || !apiHash) {
    return NextResponse.json(
      {
        error: "Telegram API credentials (telegram.api_id / telegram.api_hash) are not configured",
      },
      { status: 500 },
    );
  }

  const session = new StoreSession(sessionDir);
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 1,
  });

  try {
    await client.connect();

    if (!(await client.checkAuthorization())) {
      return NextResponse.json(
        { error: "Telegram account is not authorized — log in the bot first" },
        { status: 401 },
      );
    }

    // Fetch up to 200 dialogs — enough for a typical account; groups are sorted
    // by recency so the active ones appear first.
    const dialogs = await client.getDialogs({ limit: 200 });

    // Only genuine Telegram groups (basic groups and supergroups). Channels,
    // private chats and anything else are excluded.
    const groups: TelegramGroupRow[] = dialogs
      .filter((d) => d.isGroup)
      .map((d) => {
        const entity = (d as { entity?: unknown }).entity as
          { username?: string; participantsCount?: number; megagroup?: boolean } | null | undefined;
        return {
          chatId: String(d.id ?? ""),
          title: d.title ?? d.name ?? null,
          username: entity?.username ?? null,
          type: classify({ isGroup: !!d.isGroup, isChannel: !!d.isChannel, entity }),
          isGroup: !!d.isGroup,
          isChannel: !!d.isChannel,
          unreadCount: d.unreadCount ?? 0,
          participantsCount: entity?.participantsCount ?? null,
        };
      });

    return NextResponse.json({ groups });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "failed to list Telegram groups" },
      { status: 500 },
    );
  } finally {
    await client.disconnect().catch(() => {
      // best-effort disconnect
    });
  }
}
