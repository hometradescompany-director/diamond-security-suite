import { describe, expect, it } from "vitest";

import {
  buildRemediationPlan,
  canTransitionRemediation,
  normaliseRemediationState,
} from "../index";

describe("remediation lifecycle", () => {
  it("fails unknown stored states closed to none", () => {
    expect(normaliseRemediationState("whatever")).toBe("none");
  });

  it("requires evidence before ready-for-retest", () => {
    expect(canTransitionRemediation("in_progress", "ready_for_retest").ok).toBe(false);
    expect(
      canTransitionRemediation("in_progress", "ready_for_retest", { hasChangeEvidence: true }).ok,
    ).toBe(true);
  });

  it("never verifies from a claim alone", () => {
    expect(canTransitionRemediation("ready_for_retest", "verified").ok).toBe(false);
    expect(
      canTransitionRemediation("ready_for_retest", "verified", { hasRetestEvidence: true }).ok,
    ).toBe(true);
  });

  it("produces a retest-oriented plan without pretending to apply it", () => {
    const plan = buildRemediationPlan(
      {
        id: "f1",
        targetId: "t1",
        title: "Missing HSTS",
        standing: "confirmed_vulnerability",
        severity: "medium",
        remediation: "Set Strict-Transport-Security.",
        remediationState: "none",
      },
      { owner: "security-team", targetDate: "2026-10-01" },
    );
    expect(plan.state).toBe("planned");
    expect(plan.steps.join(" ")).toMatch(/Retest/i);
    expect(plan.caveats.join(" ")).toMatch(/does not execute/i);
  });
});
