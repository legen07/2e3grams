import { resolve } from "node:path";
import { $ } from "bun";

/** Clears core.hooksPath so git goes back to its default .git/hooks location. */
export async function uninstallHooks(root: string = resolve(import.meta.dir, "..")): Promise<void> {
  await $`git -C ${root} config --unset core.hooksPath`.nothrow();
  console.log("✔ git hooks uninstalled (core.hooksPath cleared)");
}

await uninstallHooks();
