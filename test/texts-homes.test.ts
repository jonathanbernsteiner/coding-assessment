/** The words the team and candidates read live in texts.ts files, not in the lib logic beside them; server lines go through lib/log.ts. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as decisionRules from "../lib/decisions/rules.ts";
import * as decisionSchema from "../lib/decisions/schema.ts";
import * as decisionTexts from "../lib/decisions/texts.ts";
import * as mailTemplate from "../lib/mail/template.ts";
import * as mailTexts from "../lib/mail/texts.ts";
import * as organisationDefaults from "../lib/settings/organisation-defaults.ts";
import * as organisation from "../lib/settings/organisation.ts";
import * as settingsTexts from "../lib/settings/texts.ts";
import * as flags from "../lib/submissions/flags.ts";
import * as submissionTexts from "../lib/submissions/texts.ts";
import * as verdictRules from "../lib/verdicts/rules.ts";
import * as verdictSchema from "../lib/verdicts/schema.ts";
import * as verdictTexts from "../lib/verdicts/texts.ts";

const homes = [
  { texts: submissionTexts, names: ["FLAG_LABELS"], formerly: [flags] },
  { texts: decisionTexts, names: ["DECISION_LABELS", "DECISION_MESSAGE", "DECISION_MESSAGES"], formerly: [decisionSchema, decisionRules] },
  { texts: verdictTexts, names: ["VERDICT_LABELS", "NOTE_MESSAGES"], formerly: [verdictSchema, verdictRules] },
  { texts: mailTexts, names: ["PLACEHOLDER_HINTS"], formerly: [mailTemplate] },
  { texts: settingsTexts, names: ["ORGANISATION_MESSAGES", "retentionSentence"], formerly: [organisation, organisationDefaults] },
] as const;

describe("user-facing strings", () => {
  it("are exported from their area's texts.ts and no longer from the logic", () => {
    for (const { texts, names, formerly } of homes) {
      for (const name of names) {
        expect(Object.keys(texts)).toContain(name);
        for (const module of formerly) expect(Object.keys(module)).not.toContain(name);
      }
    }
    expect(verdictTexts.NOTE_MESSAGES.tooLong(verdictSchema.MAX_NOTE_LENGTH)).toBe("Keep the note under 4000 characters.");
    expect(settingsTexts.ORGANISATION_MESSAGES.tooLong(organisation.MAX_COMPANY_NAME_LENGTH)).toBe("Keep it under 80 characters.");
  });

  it("leave the configuration save's change line to lib/log.ts", () => {
    expect(readFileSync("app/r/assessments/[id]/actions.ts", "utf8")).not.toMatch(/console\./);
  });
});
