import type { PolicyKind, Stage } from "./types";

export const BILL_STAGES: { stage: Stage; label: string }[] = [
  { stage: "introduced", label: "Introduced" },
  { stage: "committee", label: "Committee" },
  { stage: "passed_one", label: "Passed one chamber" },
  { stage: "passed_both", label: "Passed both" },
  { stage: "enacted", label: "Enacted" },
];

export const RULE_STAGES: { stage: Stage; label: string }[] = [
  { stage: "proposed", label: "Proposed rule" },
  { stage: "final", label: "Final rule" },
];

export const STAGE_LABEL: Record<Stage, string> = {
  introduced: "Introduced",
  committee: "In committee",
  passed_one: "Passed one chamber",
  passed_both: "Passed both chambers",
  enacted: "Enacted",
  failed: "Failed / vetoed",
  proposed: "Proposed rule",
  final: "Final rule",
  signed: "Signed",
};

export const KIND_LABEL: Record<PolicyKind, string> = {
  bill: "Bill",
  executive_order: "Executive order",
  rule: "Final rule",
  proposed_rule: "Proposed rule",
};

/** Infer a bill's stage from the text of its latest action. */
export function inferBillStage(actionText: string, chambersPassed = 0): Stage {
  const t = actionText.toLowerCase();
  if (/became public law|signed by (the )?(president|governor)|became law|chaptered|enacted/.test(t)) return "enacted";
  if (/vetoed|failed of passage|motion to proceed.*not agreed|died/.test(t)) return "failed";
  if (/presented to the (president|governor)|resolving differences|cleared for white house|passed (both|legislature)/.test(t))
    return "passed_both";
  if (chambersPassed >= 2) return "passed_both";
  if (/passed (the )?(house|senate)|passed\/agreed to in (house|senate)|received in the (house|senate)|on passage passed/.test(t) || chambersPassed === 1)
    return "passed_one";
  if (/committee|subcommittee|reported|referred|hearing|markup/.test(t)) return "committee";
  return "introduced";
}

/**
 * Rough probability of enactment given only the current stage.
 *
 * These are deliberately coarse, round numbers informed by public
 * congressional statistics (e.g. only a few percent of introduced bills
 * become law; most bills that clear both chambers are signed). They are a
 * transparent baseline, not a trained model.
 */
export const STAGE_BASE_RATE: Partial<Record<Stage, number>> = {
  introduced: 0.03,
  committee: 0.04,
  passed_one: 0.3,
  passed_both: 0.9,
  enacted: 1,
  failed: 0,
};

export function passageLikelihood(stage: Stage): number | undefined {
  return STAGE_BASE_RATE[stage];
}
