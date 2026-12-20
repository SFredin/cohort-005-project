// Fails when .oxlintrc.json exempts a file from a size rule that the baseline
// does not list. The rule is in size-exemptions.ts.
//
// Usage: tsx scripts/check-size-exemptions.ts

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {
  exemptionsOnlyIn,
  sizeExemptions,
  type Exemption,
  type Exemptions,
  type OxlintConfig,
} from "./size-exemptions";

const CONFIG_PATH = ".oxlintrc.json";
const BASELINE_PATH = "scripts/size-exemptions-baseline.json";

// .oxlintrc.json has comments, which JSON.parse rejects.
const parseJsonc = (text: string): unknown => {
  const { config, error } = ts.parseConfigFileTextToJson(CONFIG_PATH, text);
  if (error) throw new Error(`${CONFIG_PATH} is not valid JSON with comments`);
  return config;
};

const current = sizeExemptions(
  parseJsonc(readFileSync(CONFIG_PATH, "utf8")) as OxlintConfig
);
const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Exemptions;

// Without this, a change could add its file to the baseline as well as to the
// config. Skip it when origin/main is missing (a fresh clone of a fork, say)
// or has no baseline yet (the branch that adds this check).
const mainBaseline = (): Exemptions => {
  try {
    return JSON.parse(
      execFileSync("git", ["show", `origin/main:${BASELINE_PATH}`], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      })
    ) as Exemptions;
  } catch {
    return baseline;
  }
};

const added = exemptionsOnlyIn(current, baseline);
const stale = exemptionsOnlyIn(baseline, current);
const raised = exemptionsOnlyIn(baseline, mainBaseline());

const list = (exemptions: Exemption[]) => {
  for (const { rule, file } of exemptions) console.error(`  ${rule}: ${file}`);
};

if (added.length > 0) {
  console.error(`${CONFIG_PATH} exempts these files from a size rule:\n`);
  list(added);
  console.error(`
Take them off the exemption and make the code fit the rule: split the long
function or file, or group the parameters into one object. An exemption is
only for code that was already over when the rule arrived.
`);
}

if (stale.length > 0) {
  console.error(
    `These entries in ${BASELINE_PATH} are no longer exempt in ${CONFIG_PATH}:\n`
  );
  list(stale);
  console.error(`\nDelete them from ${BASELINE_PATH}.\n`);
}

if (raised.length > 0) {
  console.error(`These entries in ${BASELINE_PATH} are not on origin/main:\n`);
  list(raised);
  console.error(`\nThe baseline is only ever shortened. Take them back out.\n`);
}

if (added.length + stale.length + raised.length > 0) process.exit(1);
