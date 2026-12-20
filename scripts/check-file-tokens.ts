// Fails when a file is too big for an agent to read and edit in one go.
// The rule and the baseline are in file-tokens.ts.
//
// Usage:
//   tsx scripts/check-file-tokens.ts <file>...   the files lint-staged passes
//   tsx scripts/check-file-tokens.ts --all       every file git tracks

import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import {
  MAX_TOKENS,
  checkFileTokens,
  estimateTokens,
  type Baseline,
  type FileSize,
} from "./file-tokens";

const BASELINE_PATH = "scripts/file-tokens-baseline.json";

const args = process.argv.slice(2);
const allFiles = args.includes("--all");

const files = allFiles
  ? execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
      .split("\0")
      .filter(Boolean)
  : args.map((file) =>
      file.replaceAll("\\", "/").replace(`${process.cwd()}/`, "")
    );

const isBinary = (contents: Buffer) => contents.subarray(0, 8000).includes(0);

const sizes: FileSize[] = files
  // A deleted file git still tracks, a submodule or a symlink to a directory.
  .filter((file) => {
    try {
      return statSync(file).isFile();
    } catch {
      return false;
    }
  })
  .map((file) => ({ file, contents: readFileSync(file) }))
  .filter(({ contents }) => !isBinary(contents))
  .map(({ file, contents }) => ({
    file,
    tokens: estimateTokens(contents.length),
  }));

const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Baseline;
const { oversized, grown, stale } = checkFileTokens(sizes, baseline, {
  allFiles,
});

if (oversized.length > 0) {
  console.error(`These files are over ${MAX_TOKENS} tokens (bytes / 4):\n`);
  for (const { file, tokens } of oversized) {
    console.error(`  ${file}: ~${tokens} tokens`);
  }
  console.error(`
Split each file before you commit. Do not delete code or squash it onto fewer
lines to get under the limit.

How to split:
- Find the seams. Look for groups of functions, components, or tests that
  change together and share little with the rest of the file.
- Route modules (app/routes/*): keep the loader, action, and page component in
  the route file. Move the business logic into a module in app/modules/ and
  sub-components into their own files in app/components/.
- Logic that is already in a module (app/modules/<name>/): split it into more
  files under lib/. Keep the entry points (index.ts, index.server.ts) small. Do
  not add a barrel file. See app/modules/README.md.
- Tests: split by the behaviour under test, one file per area (for example
  <name>.refunds.test.ts, <name>.permissions.test.ts). Move shared fixtures
  into a fixtures file in the same tests/ folder.
- Scripts and seed data: move large data literals into their own files and
  import them.

When you are done, run \`npm run check\` and commit again.
`);
}

if (grown.length > 0) {
  console.error(
    `These files were already over ${MAX_TOKENS} tokens and are on the baseline (${BASELINE_PATH}). They may not grow:\n`
  );
  for (const { file, tokens, baseline: allowed } of grown) {
    console.error(`  ${file}: ~${tokens} tokens, baseline ~${allowed}`);
  }
  console.error(`
Put what your change adds in a file of its own (a component in
app/components/, logic in a module in app/modules/) and import it, until the
file is back at or under its baseline. Splitting the whole file is a change of
its own: leave it out of this one, and leave the baseline numbers as they are.
`);
}

if (stale.length > 0) {
  console.error(
    `These baseline entries are out of date: the file is now under ${MAX_TOKENS} tokens, or gone.\n`
  );
  for (const file of stale) console.error(`  ${file}`);
  console.error(`\nDelete their lines from ${BASELINE_PATH}.\n`);
}

if (oversized.length + grown.length + stale.length > 0) process.exit(1);
