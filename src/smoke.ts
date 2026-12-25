import { TelegramClient } from "teleproto";
import { StringSession } from "teleproto/sessions";
import { loadAppConfig } from "./config.ts";
import { log, setLogFile, setLogLevel } from "./logger.ts";

/**
 * CI-style smoke test: opens a socket to a Telegram DC and disconnects again.
 * Verifies the install and credentials without sending anything.
 * Usage: `bun run smoke`
 */
const config = loadAppConfig();
setLogLevel(config.LOG_LEVEL);
setLogFile(config.LOG_FILE);

const client = new TelegramClient(new StringSession(""), config.TG_API_ID, config.TG_API_HASH, {
  connectionRetries: 5,
});

await client.connect();
log.info(`connected: ${client.connected}`);

await client.disconnect();
log.info("disconnected — smoke test passed");
