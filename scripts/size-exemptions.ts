// The size rules in .oxlintrc.json, and the files exempt from them. The files
// that were exempt when this check arrived are listed in
// size-exemptions-baseline.json. A change may take a file off an exemption,
// never put one on: a function that is too long gets shorter instead.

export const SIZE_RULES = [
  "max-lines",
  "max-lines-per-function",
  "max-params",
  "max-depth",
] as const;

export type SizeRule = (typeof SIZE_RULES)[number];

/** Size rule to the file patterns an override turns it off or loosens for. */
export type Exemptions = Partial<Record<SizeRule, string[]>>;

export type Exemption = { rule: SizeRule; file: string };

type Override = { files?: string[]; rules?: Record<string, unknown> };
export type OxlintConfig = { overrides?: Override[] };

/**
 * Every file pattern an override sets a size rule for. Any setting counts,
 * not only "off": a higher `max` for some files is an exemption too.
 */
export function sizeExemptions(config: OxlintConfig): Exemptions {
  const exemptions: Exemptions = {};
  for (const { files = [], rules = {} } of config.overrides ?? []) {
    for (const rule of SIZE_RULES) {
      if (!(rule in rules)) continue;
      exemptions[rule] = [...(exemptions[rule] ?? []), ...files];
    }
  }
  return exemptions;
}

/** Exemptions in `after` that `before` does not have. */
export function addedExemptions(
  before: Exemptions,
  after: Exemptions
): Exemption[] {
  return SIZE_RULES.flatMap((rule) => {
    const had = new Set(before[rule] ?? []);
    return (after[rule] ?? [])
      .filter((file) => !had.has(file))
      .map((file) => ({ rule, file }));
  });
}
