// The file size rule: no file over MAX_TOKENS, except the files that were
// already over it when the rule arrived. Those are listed in
// file-tokens-baseline.json with their size at the time, and may not grow.
//
// Without the baseline, any edit to one of those files fails the pre-commit
// hook, and a one-line fix turns into a split of the whole file.

export const MAX_TOKENS = 5000;
const BYTES_PER_TOKEN = 4;

/** Tokens are estimated as bytes / 4, which is close enough for code. */
export function estimateTokens(bytes: number): number {
  return Math.ceil(bytes / BYTES_PER_TOKEN);
}

// Generated files that nobody edits by hand, and workflow files, which
// GitHub reads as one file each and which cannot be split.
const IGNORED = [
  /(^|\/)package-lock\.json$/,
  /^drizzle\//,
  /^\.github\/workflows\/[^/]+\.yml$/,
];

function isIgnored(file: string): boolean {
  return IGNORED.some((pattern) => pattern.test(file));
}

/** File path to its size in tokens when it went on the baseline. */
export type Baseline = Record<string, number>;

export type FileSize = { file: string; tokens: number };

export type TokenReport = {
  /** Files over the limit that are not on the baseline. */
  oversized: FileSize[];
  /** Baselined files that are bigger than their baseline. */
  grown: (FileSize & { baseline: number })[];
  /** Baseline entries for files that are now under the limit, or gone. */
  stale: string[];
};

/**
 * Baseline entries that `after` adds or raises over `before`. The baseline is
 * only ever lowered or deleted: raising it would let the file grow after all.
 */
export function raisedBaselineEntries(
  before: Baseline,
  after: Baseline
): string[] {
  return Object.keys(after).filter(
    (file) => before[file] === undefined || after[file] > before[file]
  );
}

/**
 * Checks file sizes against the limit and the baseline.
 *
 * `allFiles` says the sizes cover every file in the repository, so a baseline
 * entry with no matching file is a file that no longer exists.
 */
export function checkFileTokens(
  sizes: FileSize[],
  baseline: Baseline,
  { allFiles = false }: { allFiles?: boolean } = {}
): TokenReport {
  const report: TokenReport = { oversized: [], grown: [], stale: [] };
  const seen = new Set<string>();

  for (const size of sizes) {
    seen.add(size.file);
    if (isIgnored(size.file)) continue;
    const allowed = baseline[size.file];
    if (allowed === undefined) {
      if (size.tokens > MAX_TOKENS) report.oversized.push(size);
    } else if (size.tokens <= MAX_TOKENS) {
      report.stale.push(size.file);
    } else if (size.tokens > allowed) {
      report.grown.push({ ...size, baseline: allowed });
    }
  }

  if (allFiles) {
    for (const file of Object.keys(baseline)) {
      if (!seen.has(file)) report.stale.push(file);
    }
  }

  return report;
}
