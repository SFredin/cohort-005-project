import { describe, expect, it } from "vitest";
import { exemptionsOnlyIn, sizeExemptions } from "./size-exemptions";

describe("sizeExemptions", () => {
  it("collects the files of each override that turns a size rule off", () => {
    expect(
      sizeExemptions({
        overrides: [
          { files: ["a.ts", "b.ts"], rules: { "max-lines": "off" } },
          {
            files: ["c.ts"],
            rules: { "max-lines": "off", "max-depth": "off" },
          },
        ],
      })
    ).toEqual({ "max-lines": ["a.ts", "b.ts", "c.ts"], "max-depth": ["c.ts"] });
  });

  it("counts a loosened limit as an exemption", () => {
    expect(
      sizeExemptions({
        overrides: [
          {
            files: ["a.ts"],
            rules: { "max-lines-per-function": ["error", { max: 200 }] },
          },
        ],
      })
    ).toEqual({ "max-lines-per-function": ["a.ts"] });
  });

  it("covers every size rule", () => {
    const rules = {
      "max-lines": "off",
      "max-lines-per-function": "off",
      "max-params": "off",
      "max-depth": "off",
    };
    expect(
      Object.keys(sizeExemptions({ overrides: [{ files: ["a.ts"], rules }] }))
    ).toEqual(Object.keys(rules));
  });

  it("ignores overrides of other rules", () => {
    expect(
      sizeExemptions({
        overrides: [{ files: ["a.ts"], rules: { "no-console": "off" } }],
      })
    ).toEqual({});
  });

  it("handles a config with no overrides, or an override with no files", () => {
    expect(sizeExemptions({})).toEqual({});
    expect(
      sizeExemptions({ overrides: [{ rules: { "max-lines": "off" } }] })
    ).toEqual({ "max-lines": [] });
    expect(sizeExemptions({ overrides: [{ files: ["a.ts"] }] })).toEqual({});
  });
});

describe("exemptionsOnlyIn", () => {
  it("is empty when every entry is in the other list", () => {
    expect(
      exemptionsOnlyIn(
        { "max-lines": ["b.ts"] },
        { "max-lines": ["a.ts", "b.ts"] }
      )
    ).toEqual([]);
  });

  it("reports a file the other list does not exempt", () => {
    expect(
      exemptionsOnlyIn(
        { "max-lines": ["a.ts", "new.ts"] },
        { "max-lines": ["a.ts"] }
      )
    ).toEqual([{ rule: "max-lines", file: "new.ts" }]);
  });

  it("reports a file already exempt from one rule but new to another", () => {
    expect(
      exemptionsOnlyIn(
        { "max-lines": ["a.ts"], "max-params": ["a.ts"] },
        { "max-lines": ["a.ts"] }
      )
    ).toEqual([{ rule: "max-params", file: "a.ts" }]);
  });

  it("reports additions to several rules in rule order", () => {
    expect(
      exemptionsOnlyIn(
        { "max-depth": ["d.ts"], "max-lines": ["a.ts", "b.ts"] },
        {}
      )
    ).toEqual([
      { rule: "max-lines", file: "a.ts" },
      { rule: "max-lines", file: "b.ts" },
      { rule: "max-depth", file: "d.ts" },
    ]);
  });
});
