import { chmodSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { $ } from "bun";

const HOOKS = ["commit-msg", "pre-commit", "post-commit"] as const;

/**
 * Points git at the checked-in .githooks directory and makes the hooks
 * executable. Runs automatically on `bun install` via the `prepare` script,
 * and manually via `bun run hooks:install`.
 */
export async function installHooks(root: string = resolve(import.meta.dir, "..")): Promise<void> {
  const gitDir = join(root, ".git");
  const hooksDir = join(root, ".githooks");

  if (!existsSync(gitDir)) {
    console.warn(
      "ⓘ not a git repository yet — skipping hook install. Run `git init`, then `bun run hooks:install`.",
    );
    return;
  }
  if (!existsSync(hooksDir)) {
    console.error(`✖ missing ${hooksDir}`);
    process.exitCode = 1;
    return;
  }

  for (const hook of HOOKS) {
    chmodSync(join(hooksDir, hook), 0o755);
  }

  await $`git -C ${root} config core.hooksPath .githooks`;
  console.log(`✔ git hooks installed (${HOOKS.join(", ")}) — core.hooksPath=.githooks`);
}

await installHooks();
