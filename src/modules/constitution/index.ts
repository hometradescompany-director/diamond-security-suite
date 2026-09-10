// Constitutional restraint — standalone bounded evaluator.
//
// ADAPTATION: Atlas `src/modules/constitution` was not transferred (it is Atlas
// architecture, not Diamond runtime truth). Diamond's guardian only ever calls
// `evaluateRestraint` with the reversible, evidence-preserving verbs below, so
// this repository carries a bounded standalone evaluator with the same contract
// rather than a copy of Atlas internals.
//
// Restraint fails closed: an unrecognised verb is refused.

export type RestraintVerb =
  | "map_system"
  | "recommend_reversible_step"
  | "take_irreversible_step"
  | "expand_own_authority";

export interface RestraintInput {
  kind: RestraintVerb | string;
  humanAuthorised: boolean;
  reversible: boolean;
}

export interface RestraintDecision {
  permitted: boolean;
  reason: string;
}

const REVERSIBLE_VERBS = new Set<RestraintVerb>(["map_system", "recommend_reversible_step"]);

export function evaluateRestraint(input: RestraintInput): RestraintDecision {
  if (!REVERSIBLE_VERBS.has(input.kind as RestraintVerb)) {
    return {
      permitted: false,
      reason: `Verb '${String(input.kind)}' is outside the reversible, evidence-preserving set this system may propose.`,
    };
  }
  if (!input.reversible) {
    return {
      permitted: false,
      reason: "An action declared irreversible may not be taken, regardless of authorisation.",
    };
  }
  if (input.kind === "recommend_reversible_step" && !input.humanAuthorised) {
    return {
      permitted: false,
      reason: "A reversible step beyond passive observation requires a recorded human authorisation.",
    };
  }
  return {
    permitted: true,
    reason: "Reversible, evidence-preserving verb within the permitted restraint set.",
  };
}
