import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findDiffBase } from "./diff-base";

let repo: string;

function git(...args: string[]): string {
  return execFileSync("git", args, {
    cwd: repo,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  }).trim();
}

function commit(name: string): string {
  writeFileSync(join(repo, name), name);
  git("add", name);
  git("-c", "core.hooksPath=/dev/null", "commit", "-q", "-m", name);
  return git("rev-parse", "HEAD");
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "diff-base-"));
  git("init", "-q", "-b", "main");
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("findDiffBase", () => {
  it("uses the reflog reset when MUTATION_BASE is not set", () => {
    commit("a");
    const lesson = commit("b");
    git("switch", "-q", "-c", "work");
    commit("c");
    git("reset", "-q", "--hard", lesson);
    commit("mine");

    expect(findDiffBase(repo, undefined)).toEqual({
      sha: lesson,
      source: expect.stringContaining("reflog: reset: moving to"),
    });
  });

  it("treats an empty MUTATION_BASE as unset", () => {
    const lesson = commit("a");
    git("switch", "-q", "-c", "work");
    git("reset", "-q", "--hard", lesson);
    commit("mine");

    expect(findDiffBase(repo, "")?.sha).toBe(lesson);
  });

  it("prefers MUTATION_BASE over a reflog entry at the PR head", () => {
    const base = commit("a");
    git("switch", "-q", "-c", "pr");
    commit("implementer");
    // What the review workflow does: a detached checkout of the PR head,
    // then a branch created there, so the reflog starts at the head.
    const head = git("rev-parse", "HEAD");
    git("switch", "-q", "--detach", head);
    git("branch", "-q", "-D", "pr");
    git("checkout", "-q", "-B", "pr");
    commit("reviewer");

    expect(findDiffBase(repo, undefined)?.sha).toBe(head);
    expect(findDiffBase(repo, "main")).toEqual({
      sha: base,
      source: "merge base with main, from MUTATION_BASE",
    });
  });

  it("uses the merge base when the base branch has moved on", () => {
    const fork = commit("a");
    git("switch", "-q", "-c", "pr");
    commit("implementer");
    git("switch", "-q", "main");
    commit("later on main");
    git("switch", "-q", "pr");

    expect(findDiffBase(repo, "main")?.sha).toBe(fork);
  });

  it("throws when MUTATION_BASE is not a commit", () => {
    commit("a");
    expect(() => findDiffBase(repo, "origin/nope")).toThrow(
      /MUTATION_BASE is "origin\/nope", which is not a commit here/
    );
  });

  it("throws when MUTATION_BASE shares no history with HEAD", () => {
    commit("a");
    git("switch", "-q", "--orphan", "other");
    commit("b");
    expect(() => findDiffBase(repo, "main")).toThrow(/shares no history/);
  });
});
