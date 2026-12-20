import { describe, expect, it } from "vitest";
import {
  MAX_TOKENS,
  checkFileTokens,
  estimateTokens,
  raisedBaselineEntries,
} from "./file-tokens";

const over = MAX_TOKENS + 1000;

describe("estimateTokens", () => {
  it("counts four bytes to a token, rounding up", () => {
    expect(estimateTokens(0)).toBe(0);
    expect(estimateTokens(4)).toBe(1);
    expect(estimateTokens(5)).toBe(2);
  });
});

describe("checkFileTokens", () => {
  it("passes a file at the limit", () => {
    const report = checkFileTokens([{ file: "a.ts", tokens: MAX_TOKENS }], {});
    expect(report).toEqual({ oversized: [], grown: [], stale: [] });
  });

  it("fails a file over the limit that is not on the baseline", () => {
    const report = checkFileTokens(
      [{ file: "a.ts", tokens: MAX_TOKENS + 1 }],
      {}
    );
    expect(report.oversized).toEqual([
      { file: "a.ts", tokens: MAX_TOKENS + 1 },
    ]);
  });

  it("skips generated and workflow files", () => {
    const report = checkFileTokens(
      [
        { file: "package-lock.json", tokens: over },
        { file: "drizzle/0001.sql", tokens: over },
        { file: ".github/workflows/ci.yml", tokens: over },
      ],
      {}
    );
    expect(report.oversized).toEqual([]);
  });

  it("passes a baselined file that has not grown", () => {
    const report = checkFileTokens([{ file: "big.ts", tokens: over }], {
      "big.ts": over,
    });
    expect(report).toEqual({ oversized: [], grown: [], stale: [] });
  });

  it("passes a baselined file that shrank but is still over the limit", () => {
    const report = checkFileTokens([{ file: "big.ts", tokens: over - 10 }], {
      "big.ts": over,
    });
    expect(report).toEqual({ oversized: [], grown: [], stale: [] });
  });

  it("fails a baselined file that grew", () => {
    const report = checkFileTokens([{ file: "big.ts", tokens: over + 1 }], {
      "big.ts": over,
    });
    expect(report.grown).toEqual([
      { file: "big.ts", tokens: over + 1, baseline: over },
    ]);
    expect(report.oversized).toEqual([]);
  });

  it("reports a baselined file that is now under the limit as stale", () => {
    const report = checkFileTokens([{ file: "big.ts", tokens: MAX_TOKENS }], {
      "big.ts": over,
    });
    expect(report.stale).toEqual(["big.ts"]);
  });

  it("reports a baselined file that is gone, when every file was checked", () => {
    const baseline = { "gone.ts": over };
    expect(
      checkFileTokens([], baseline, { coversWholeRepo: true }).stale
    ).toEqual(["gone.ts"]);
  });

  it("leaves unchecked baseline entries alone when only some files were checked", () => {
    expect(checkFileTokens([], { "big.ts": over }).stale).toEqual([]);
  });

  it("does not report an ignored file on the baseline as gone", () => {
    const report = checkFileTokens(
      [{ file: "package-lock.json", tokens: over }],
      { "package-lock.json": over },
      { coversWholeRepo: true }
    );
    expect(report).toEqual({ oversized: [], grown: [], stale: [] });
  });

  it("reports each kind of failure in one call", () => {
    const report = checkFileTokens(
      [
        { file: "new.ts", tokens: over },
        { file: "big.ts", tokens: over + 1 },
        { file: "small.ts", tokens: 10 },
      ],
      { "big.ts": over, "small.ts": over }
    );
    expect(report).toEqual({
      oversized: [{ file: "new.ts", tokens: over }],
      grown: [{ file: "big.ts", tokens: over + 1, baseline: over }],
      stale: ["small.ts"],
    });
  });
});

describe("raisedBaselineEntries", () => {
  it("allows entries that are lowered, kept or deleted", () => {
    expect(
      raisedBaselineEntries(
        { "a.ts": over, "b.ts": over, "c.ts": over },
        { "a.ts": over - 1, "b.ts": over }
      )
    ).toEqual([]);
  });

  it("reports entries that are raised or added", () => {
    expect(
      raisedBaselineEntries(
        { "a.ts": over },
        { "a.ts": over + 1, "new.ts": over }
      )
    ).toEqual(["a.ts", "new.ts"]);
  });
});
