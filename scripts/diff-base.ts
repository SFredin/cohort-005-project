/**
 * The commit that "your diff" is measured from, for `mutate-diff.ts`.
 *
 * In order:
 *
 * 1. `MUTATION_BASE`, if set and not empty: the merge base of that ref and HEAD. The review
 *    workflow sets it to `origin/<PR base>`, because its branch is created at
 *    the PR head and the reflog would put the base there. The merge base, not
 *    the ref, so that lines the base branch changed after the PR forked are
 *    not graded as the PR's. If it is set and does not resolve, this throws:
 *    a wrong base must stop the run, not fall back and report "0 mutants".
 * 2. The last reset (or branch creation) in the current branch's reflog, if
 *    HEAD still contains it. After `npm run reset <slug>`, that is the commit
 *    you reset to: everything after it is yours.
 * 3. The merge base with `origin/main`, then with `main`.
 * 4. Nothing. The caller then examines only the uncommitted changes.
 */
import { execFileSync } from "node:child_process";

export type DiffBase = { sha: string; source: string };

/**
 * Git's output, one line per entry, or null if git failed. The buffer matches
 * `mutate-diff.ts`: past the 1 MB default, a long reflog would fail here and
 * silently read as "no reflog".
 */
function git(cwd: string, args: string[]): string[] | null {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return null;
  }
}

function fromMutationBase(cwd: string, ref: string): DiffBase {
  if (!git(cwd, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])) {
    throw new Error(`MUTATION_BASE is "${ref}", which is not a commit here.`);
  }
  const [sha] = git(cwd, ["merge-base", ref, "HEAD"]) ?? [];
  if (!sha) {
    throw new Error(
      `MUTATION_BASE is "${ref}", which shares no history with HEAD.`
    );
  }
  return { sha, source: `merge base with ${ref}, from MUTATION_BASE` };
}

function fromReflog(cwd: string): DiffBase | null {
  const [branch] =
    git(cwd, ["symbolic-ref", "--quiet", "--short", "HEAD"]) ?? [];
  const reflog =
    git(cwd, [
      "reflog",
      "show",
      "--format=%H%x09%gs",
      branch ? `refs/heads/${branch}` : "HEAD",
    ]) ?? [];
  for (const line of reflog) {
    const [sha, subject = ""] = line.split("\t");
    const isStart =
      subject.startsWith("reset: moving to") ||
      subject.startsWith("branch: Created from");
    if (!sha || !isStart) continue;
    // A reset that HEAD has since moved away from (a rebase, say) is no
    // longer the start of your work. Stop looking, and use the merge base.
    // `--is-ancestor` prints nothing: the exit code is the answer.
    if (git(cwd, ["merge-base", "--is-ancestor", sha, "HEAD"]) !== null) {
      return { sha, source: `reflog: ${subject}` };
    }
    break;
  }
  return null;
}

/**
 * `mutationBase` is the caller's `MUTATION_BASE`, passed in rather than read
 * here: a default of `process.env.MUTATION_BASE` would also replace an
 * explicit `undefined`, so a caller could not ask for the reflog base while
 * the variable is set (as it is in the review workflow).
 */
export function findDiffBase(
  cwd: string,
  mutationBase: string | undefined
): DiffBase | null {
  // An empty value (`MUTATION_BASE=`) is unset, not a ref that fails.
  if (mutationBase) return fromMutationBase(cwd, mutationBase);

  const fromLog = fromReflog(cwd);
  if (fromLog) return fromLog;

  for (const ref of ["origin/main", "main"]) {
    const [sha] = git(cwd, ["merge-base", "HEAD", ref]) ?? [];
    if (sha) return { sha, source: `merge base with ${ref}` };
  }
  return null;
}
