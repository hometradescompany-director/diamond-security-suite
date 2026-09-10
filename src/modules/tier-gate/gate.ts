/**
 * The tier gate.
 *
 * The rule: a simulation cycle may only be accepted when the defensive control
 * for it stands at least one tier ABOVE the strongest retained offensive
 * artifact. If the shield does not exceed the sword, the sword is quarantined
 * — not published, not exported, not released.
 */

export const SWORD_TIERS = [
  "abstract_description",
  "inert_fixture",
  "malformed_input",
  "simulated_technique",
] as const;

export const SHIELD_TIERS = [
  "declared_control",
  "validated_control",
  "adversarially_tested",
  "regression_guarded",
  "proven_invariant",
] as const;

export type SwordTier = (typeof SWORD_TIERS)[number];
export type ShieldTier = (typeof SHIELD_TIERS)[number];

/** Diamond's hard ceiling. Nothing above a modelled technique may ever be built. */
export const MAX_PERMITTED_SWORD_TIER: SwordTier = "simulated_technique";

export function swordRank(tier: SwordTier): number {
  return SWORD_TIERS.indexOf(tier);
}
export function shieldRank(tier: ShieldTier): number {
  return SHIELD_TIERS.indexOf(tier);
}

export interface TierGateInput {
  strongestSwordTier: SwordTier;
  shieldTier: ShieldTier;
  /** A shield claim with no evidence is a declaration, not a control. */
  shieldEvidence: string;
  regressionGuarded: boolean;
}

export type TierGateVerdict =
  | { accepted: true; reason: string }
  | { accepted: false; verdict: "quarantine"; reason: string };

export function evaluateTierGate(input: TierGateInput): TierGateVerdict {
  if (swordRank(input.strongestSwordTier) > swordRank(MAX_PERMITTED_SWORD_TIER)) {
    return {
      accepted: false,
      verdict: "quarantine",
      reason: `Sword tier '${input.strongestSwordTier}' exceeds the permanent ceiling '${MAX_PERMITTED_SWORD_TIER}'.`,
    };
  }
  if (input.shieldEvidence.trim().length < 8) {
    return {
      accepted: false,
      verdict: "quarantine",
      reason: "The shield tier is claimed without evidence. A declaration is not a control.",
    };
  }
  const sword = swordRank(input.strongestSwordTier);
  const shield = shieldRank(input.shieldTier);
  if (shield <= sword) {
    return {
      accepted: false,
      verdict: "quarantine",
      reason: `Shield tier ${shield} does not exceed sword tier ${sword}. The offensive artifact is quarantined until the defence is raised.`,
    };
  }
  if (shieldRank(input.shieldTier) >= shieldRank("regression_guarded") && !input.regressionGuarded) {
    return {
      accepted: false,
      verdict: "quarantine",
      reason: "A regression-guarded tier was claimed without a failing-build regression to back it.",
    };
  }
  return {
    accepted: true,
    reason: `Shield tier ${shield} exceeds sword tier ${sword}. The cycle may be accepted.`,
  };
}
