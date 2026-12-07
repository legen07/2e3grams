import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { $ } from "bun";

/**
 * Commit flags 2e3grams accepts, and the semantic-version bump each one earns.
 * Every commit increments the version — at least a patch.
 */
export const ALLOWED_FLAGS = ["feat", "chore", "fix", "bug", "upgrade", "ci"] as const;
export type Flag = (typeof ALLOWED_FLAGS)[number];

export type BumpLevel = "major" | "minor" | "patch";

const FLAG_BUMP: Record<Flag, Exclude<BumpLevel, "major">> = {
  feat: "minor",
  upgrade: "minor",
  fix: "patch",
  bug: "patch",
  chore: "patch",
  ci: "patch",
};

const FLAG_SECTION: Record<Flag, string> = {
  feat: "Added",
  upgrade: "Upgraded",
  fix: "Fixed",
  bug: "Fixed",
  chore: "Changed",
  ci: "Changed",
};

export type ParsedCommit =
  | { kind: "conventional"; flag: Flag; breaking: boolean; subject: string }
  | { kind: "merge"; breaking: false; subject: string };

const FLAG_PATTERN = /^(feat|chore|fix|bug|upgrade|ci)(?:\([^)]+\))?(!)?:\s*(.+)$/;

function firstContentLine(raw: string): string {
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) return trimmed;
  }
  return "";
}

/** Parses a raw commit message. Returns null when it breaks the flag rule. */
export function parseCommitMessage(raw: string): ParsedCommit | null {
  const first = firstContentLine(raw);
  if (!first) return null;

  if (/^merge\b/i.test(first)) {
    return { kind: "merge", breaking: false, subject: first };
  }

  const match = FLAG_PATTERN.exec(first);
  const flag = match?.[1];
  const subject = match?.[3];
  if (!flag || !subject) return null;
  if (!(ALLOWED_FLAGS as readonly string[]).includes(flag)) return null;

  const breaking = match[2] === "!" || /^breaking[ -]change:/im.test(raw);
  return { kind: "conventional", flag: flag as Flag, breaking, subject: subject.trim() };
}

export function bumpLevel(parsed: ParsedCommit): BumpLevel {
  if (parsed.kind === "merge") return "patch";
  return parsed.breaking ? "major" : FLAG_BUMP[parsed.flag];
}

export function sectionFor(parsed: ParsedCommit): string {
  if (parsed.kind === "merge") return "Changed";
  return parsed.breaking ? "Breaking changes" : FLAG_SECTION[parsed.flag];
}

export function subjectFor(parsed: ParsedCommit): string {
  if (parsed.kind === "conventional" && parsed.breaking) {
    return `**BREAKING** ${parsed.subject}`;
  }
  return parsed.subject;
}

/** Pure semver arithmetic on a plain `x.y.z` string. */
export function bumpVersion(version: string, level: BumpLevel): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) throw new Error(`invalid semver in package.json: "${version}"`);

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (Number.isNaN(major) || Number.isNaN(minor) || Number.isNaN(patch)) {
    throw new Error(`invalid semver in package.json: "${version}"`);
  }

  switch (level) {
    case "major":
      return `${major + 1}.0.0`;
    case "minor":
      return `${major}.${minor + 1}.0`;
    case "patch":
      return `${major}.${minor}.${patch + 1}`;
  }
}

export function changelogEntry(
  version: string,
  dateIso: string,
  section: string,
  subject: string,
): string {
  return `## [${version}] - ${dateIso}\n\n### ${section}\n\n- ${subject}\n`;
}

/** Version + subject of the topmost changelog entry; null when there is none. */
export interface ChangelogTop {
  version: string;
  subject: string;
}

/** Extracts the topmost `## [x.y.z] - date` block's version and subject line. */
export function parseTopEntry(changelog: string): ChangelogTop | null {
  const versionMatch = /^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}/m.exec(changelog);
  if (!versionMatch || versionMatch.index === undefined) return null;
  const rest = changelog.slice(versionMatch.index);
  const subjectMatch = /^- (.+)$/m.exec(rest);
  if (!subjectMatch) return null;
  const version = versionMatch[1] ?? "";
  const subject = subjectMatch[1] ?? "";
  if (!version || !subject) return null;
  return { version, subject };
}

/**
 * The guard against double bumps: the commit at HEAD already carries a
 * changelog entry whose version matches HEAD's package.json and whose subject
 * matches this commit — i.e. it has been versioned already. This makes plain
 * `git commit --amend` and interactive rebase replays safe.
 */
export function alreadyVersioned(
  vhead: string,
  top: ChangelogTop | null,
  parsed: ParsedCommit,
): boolean {
  return top !== null && top.version === vhead && top.subject === subjectFor(parsed);
}

function prependChangelog(existing: string, entry: string): string {
  const title = "# Changelog\n\n";
  if (!existing.startsWith("# Changelog")) {
    return `${title}${entry}${existing.trim()}\n`;
  }
  return `${title}${entry}${existing.slice(title.length).trimStart()}`;
}

async function gitText(root: string, args: string[]): Promise<string | null> {
  try {
    const out = await $`git -C ${root} ${args}`;
    return out.stdout.toString();
  } catch {
    return null;
  }
}

function extractVersion(pkgText: string): string | null {
  const parsed = JSON.parse(pkgText) as { version?: unknown };
  return typeof parsed.version === "string" ? parsed.version : null;
}

const USAGE = `
commit messages must start with a flag followed by ":"

  allowed flags and their bumps:
    feat      new feature for users            (minor)
    upgrade   dependency / tooling upgrade     (minor)
    fix       bug fix                          (patch)
    bug       bug fix                          (patch)
    chore     maintenance                      (patch)
    ci        CI / build pipeline              (patch)

  breaking changes: append "!" to the flag, or add a "BREAKING CHANGE: note" footer
    feat!: drop the legacy session format        (major)

  examples:
    feat: rotate products by group persona
    chore: Added commenting to messages
    fix(db): guard against duplicate chat ids
`.trim();

/** commit-msg hook: rejects anything that breaks the flag rule. */
export async function validateMessageFile(messageFilePath: string): Promise<void> {
  if (!messageFilePath) {
    console.error("bump: no commit message file path given");
    process.exit(1);
  }

  let raw: string;
  try {
    raw = readFileSync(messageFilePath, "utf8");
  } catch {
    console.error(`bump: cannot read commit message file: ${messageFilePath}`);
    process.exit(1);
  }

  const parsed = parseCommitMessage(raw);
  if (!parsed) {
    console.error(`${"\x1b[31m"}✖ invalid commit message\x1b[0m\n\n${USAGE}`);
    process.exit(1);
  }
}

/**
 * post-commit hook: bumps package.json + CHANGELOG.md for the just-created
 * commit and folds both back into it with `git commit --amend --no-verify`.
 *
 * Reading the bump from HEAD's own tree makes plain amends and rebase replays
 * no-ops: once the commit carries its entry, `alreadyVersioned` short-circuits.
 * (Modern git snapshots the index before commit-msg runs, so a commit-msg hook
 * cannot stage the bump into the commit — that's why this lives post-commit.)
 */
export async function bumpHeadCommit(root: string = resolve(import.meta.dir, "..")): Promise<void> {
  const message = await gitText(root, ["log", "-1", "--pretty=%B"]);
  if (message === null) {
    console.warn("bump: cannot read HEAD commit message — skipping");
    return;
  }

  const parsed = parseCommitMessage(message);
  if (!parsed) {
    console.warn("bump: HEAD message breaks the flag rule — skipping (reword with a flag)");
    return;
  }

  const headPkg = await gitText(root, ["show", "HEAD:package.json"]);
  if (headPkg === null) {
    console.warn("bump: HEAD has no package.json — skipping");
    return;
  }
  const vhead = extractVersion(headPkg);
  if (!vhead) {
    console.warn("bump: HEAD package.json has no version — skipping");
    return;
  }

  const headChangelog = await gitText(root, ["show", "HEAD:CHANGELOG.md"]);
  const top = headChangelog === null ? null : parseTopEntry(headChangelog);

  if (alreadyVersioned(vhead, top, parsed)) return; // amend / rebase replay — already done

  const level = bumpLevel(parsed);
  let next: string;
  try {
    next = bumpVersion(vhead, level);
  } catch (err) {
    console.warn(`bump: ${(err as Error).message}`);
    return;
  }

  const pkgPath = resolve(root, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: unknown };
  pkg.version = next;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  const changelogPath = resolve(root, "CHANGELOG.md");
  const existing = existsSync(changelogPath) ? readFileSync(changelogPath, "utf8") : "";
  const dateIso = new Date().toISOString().slice(0, 10);
  const entry = changelogEntry(next, dateIso, sectionFor(parsed), subjectFor(parsed));
  writeFileSync(changelogPath, prependChangelog(existing, entry));

  await $`git -C ${root} add ${pkgPath} ${changelogPath}`;
  const amend = await $`git -C ${root} commit --amend --no-edit --no-verify`.nothrow();
  if (amend.exitCode !== 0) {
    console.warn("bump: amend failed — version files are staged, finish the commit manually");
    return;
  }

  console.log(`bump: ${vhead} → ${next} (${level}) folded into the commit · ${subjectFor(parsed)}`);
}
