import { describe, expect, it } from "vitest";

import { evaluateTierGate, MAX_PERMITTED_SWORD_TIER, shieldRank, swordRank } from "../gate";

const EVIDENCE = "tests/invariants/tier-gate.test.ts";

describe("the shield must exceed the sword", () => {
  it("quarantines when the shield only matches the sword", () => {
    const verdict = evaluateTierGate({
      strongestSwordTier: "inert_fixture",
      shieldTier: "validated_control",
      shieldEvidence: EVIDENCE,
      regressionGuarded: false,
    });
    expect(verdict.accepted).toBe(false);
  });

  it("accepts when the shield stands a tier above the sword", () => {
    const verdict = evaluateTierGate({
      strongestSwordTier: "inert_fixture",
      shieldTier: "adversarially_tested",
      shieldEvidence: EVIDENCE,
      regressionGuarded: false,
    });
    expect(verdict.accepted).toBe(true);
  });

  it("quarantines a shield claim with no evidence behind it", () => {
    const verdict = evaluateTierGate({
      strongestSwordTier: "abstract_description",
      shieldTier: "proven_invariant",
      shieldEvidence: "",
      regressionGuarded: true,
    });
    expect(verdict.accepted).toBe(false);
  });

  it("quarantines a regression-guarded claim with no regression", () => {
    const verdict = evaluateTierGate({
      strongestSwordTier: "inert_fixture",
      shieldTier: "regression_guarded",
      shieldEvidence: EVIDENCE,
      regressionGuarded: false,
    });
    expect(verdict.accepted).toBe(false);
  });

  it("keeps the permanent ceiling at a simulated technique", () => {
    expect(MAX_PERMITTED_SWORD_TIER).toBe("simulated_technique");
    expect(swordRank(MAX_PERMITTED_SWORD_TIER)).toBe(3);
    expect(shieldRank("proven_invariant")).toBe(4);
  });

  it("leaves at least one shield tier above the maximum sword tier", () => {
    expect(shieldRank("proven_invariant")).toBeGreaterThan(swordRank(MAX_PERMITTED_SWORD_TIER));
  });
});
