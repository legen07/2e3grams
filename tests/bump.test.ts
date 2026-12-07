import { test, expect } from "bun:test";
import {
  ALLOWED_FLAGS,
  alreadyVersioned,
  bumpLevel,
  bumpVersion,
  changelogEntry,
  parseCommitMessage,
  parseTopEntry,
  sectionFor,
  subjectFor,
} from "../scripts/bump.ts";

test("parses the canonical example from the project rules", () => {
  expect(parseCommitMessage("chore: Added commenting to messages")).toEqual({
    kind: "conventional",
    flag: "chore",
    breaking: false,
    subject: "Added commenting to messages",
  });
});

test("accepts an optional scope", () => {
  const parsed = parseCommitMessage("fix(db): guard against duplicate chat ids");
  expect(parsed?.kind).toBe("conventional");
  if (parsed?.kind === "conventional") {
    expect(parsed.flag).toBe("fix");
    expect(parsed.subject).toBe("guard against duplicate chat ids");
  }
});

test("breaking change via bang flag", () => {
  expect(parseCommitMessage("feat!: rewrite the engagement engine")).toEqual({
    kind: "conventional",
    flag: "feat",
    breaking: true,
    subject: "rewrite the engagement engine",
  });
});

test("breaking change via footer", () => {
  const parsed = parseCommitMessage(
    "upgrade: bump teleproto\n\nbody text\n\nBREAKING CHANGE: sessions migrate automatically",
  );
  const expected = {
    kind: "conventional" as const,
    flag: "upgrade" as const,
    breaking: true,
    subject: "bump teleproto",
  };
  expect(parsed).toEqual(expected);
});

test("ignores comment lines the commit template adds", () => {
  expect(parseCommitMessage("# Please enter the commit message...\nfeat: real subject\n")).toEqual({
    kind: "conventional",
    flag: "feat",
    breaking: false,
    subject: "real subject",
  });
});

test("rejects messages that break the flag rule", () => {
  expect(parseCommitMessage("added a thing")).toBe(null);
  expect(parseCommitMessage("Feat: capitalized flag")).toBe(null);
  expect(parseCommitMessage("no flag here at all")).toBe(null);
  expect(parseCommitMessage("")).toBe(null);
  expect(parseCommitMessage("# only comments\n")).toBe(null);
});

test("merge commits are accepted and bump to patch", () => {
  const parsed = parseCommitMessage("Merge branch 'feat/personas' into main");
  expect(parsed?.kind).toBe("merge");
  expect(bumpLevel(parsed!)).toBe("patch");
  expect(sectionFor(parsed!)).toBe("Changed");
});

test("each flag maps to its documented bump level", () => {
  expect(bumpLevel(parseCommitMessage("feat: a")!)).toBe("minor");
  expect(bumpLevel(parseCommitMessage("upgrade: b")!)).toBe("minor");
  expect(bumpLevel(parseCommitMessage("fix: c")!)).toBe("patch");
  expect(bumpLevel(parseCommitMessage("bug: d")!)).toBe("patch");
  expect(bumpLevel(parseCommitMessage("chore: e")!)).toBe("patch");
  expect(bumpLevel(parseCommitMessage("ci: f")!)).toBe("patch");
});

test("sections follow keep-a-changelog naming", () => {
  expect(sectionFor(parseCommitMessage("feat: a")!)).toBe("Added");
  expect(sectionFor(parseCommitMessage("fix: a")!)).toBe("Fixed");
  expect(sectionFor(parseCommitMessage("bug: a")!)).toBe("Fixed");
  expect(sectionFor(parseCommitMessage("upgrade: a")!)).toBe("Upgraded");
  expect(sectionFor(parseCommitMessage("chore: a")!)).toBe("Changed");
  expect(sectionFor(parseCommitMessage("ci: a")!)).toBe("Changed");
});

test("breaking commits land in their own section", () => {
  const parsed = parseCommitMessage("fix!: drop the old session format")!;
  expect(sectionFor(parsed)).toBe("Breaking changes");
  expect(subjectFor(parsed)).toBe("**BREAKING** drop the old session format");
});

test("bumpVersion does x.y.z arithmetic", () => {
  expect(bumpVersion("0.1.0", "patch")).toBe("0.1.1");
  expect(bumpVersion("0.1.9", "minor")).toBe("0.2.0");
  expect(bumpVersion("1.9.9", "major")).toBe("2.0.0");
  expect(() => bumpVersion("v0.1", "patch")).toThrow();
});

test("changelog entries render in keep-a-changelog format", () => {
  expect(changelogEntry("0.1.0", "2026-12-07", "Added", "initialize project")).toBe(
    "## [0.1.0] - 2026-12-07\n\n### Added\n\n- initialize project\n",
  );
});

test("the allowed flag set is exactly the documented one", () => {
  expect([...ALLOWED_FLAGS]).toEqual(["feat", "chore", "fix", "bug", "upgrade", "ci"]);
});

test("parseTopEntry reads the newest changelog entry", () => {
  const changelog = `# Changelog

## [0.1.1] - 2026-12-07

### Changed

- document the post-commit hook

## [0.1.0] - 2026-12-07

### Added

- initialize 2e3grams project
`;
  expect(parseTopEntry(changelog)).toEqual({
    version: "0.1.1",
    subject: "document the post-commit hook",
  });
});

test("parseTopEntry survives a changelog without entries", () => {
  expect(parseTopEntry("# Changelog\n")).toBe(null);
  expect(parseTopEntry("")).toBe(null);
});

test("alreadyVersioned only matches both version and subject", () => {
  const parsed = parseCommitMessage("fix: guard duplicate chat ids")!;
  const top = { version: "0.1.1", subject: "guard duplicate chat ids" };
  expect(alreadyVersioned("0.1.1", top, parsed)).toBe(true);
  expect(alreadyVersioned("0.1.0", top, parsed)).toBe(false);
  expect(alreadyVersioned("0.1.1", { ...top, subject: "something else" }, parsed)).toBe(false);
  expect(alreadyVersioned("0.1.1", null, parsed)).toBe(false);
});
