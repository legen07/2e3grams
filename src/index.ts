import { listGroups } from "./db/groups.ts";
import { openDb } from "./db/client.ts";
import { createModels } from "./ai/model.ts";
import { connectClient } from "./telegram/client.ts";
import { registerHandlers } from "./telegram/router.ts";
import { Guardrail } from "./engine/guardrail.ts";
import { loadAppConfig } from "./config.ts";
import { log, setLogLevel } from "./logger.ts";
import type { Runtime } from "./runtime.ts";

async function main(): Promise<void> {
  const config = loadAppConfig();
  setLogLevel(config.LOG_LEVEL);

  const db = openDb(config.DB_PATH);
  const models = createModels(config);
  const guardrail = new Guardrail(db, {
    maxPerHour: config.MAX_REPLIES_PER_HOUR,
    maxPerDay: config.MAX_REPLIES_PER_DAY,
    cooldownMs: config.COOLDOWN_AFTER_SEND_MS,
  });

  const client = await connectClient(config);
  const me = await client.getMe();
  log.info(`signed in as @${me.username ?? "<no username>"} (id ${me.id.toString()})`);

  const groups = listGroups(db, { activeOnly: true });
  const names =
    groups.map((g) => g.title ?? g.chatId).join(", ") || "(none yet — run `bun run manage`)";
  log.info(`watching ${groups.length} group(s): ${names}`);

  const runtime: Runtime = {
    db,
    config,
    guardrail,
    model: models.model,
    fastModel: models.fast,
  };
  registerHandlers(client, runtime);

  log.info("press Ctrl+C to stop");

  // Keep the process alive until signaled — `client.disconnected` is a boolean,
  // not a Promise, so awaiting it would exit immediately.
  await new Promise<void>((resolve) => {
    process.on("SIGINT", () => resolve());
    process.on("SIGTERM", () => resolve());
  });

  await client.disconnect();
  log.info("disconnected — bye");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
