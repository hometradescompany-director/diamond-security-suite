import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_ACCOUNTABILITY_ACTIONS,
  assessReferralReadiness,
  compileAccountabilityCase,
} from "../lib/accountability";

const supportingEvidence = [
  {
    id: "evidence-1",
    kind: "diamond_evidence_record" as const,
    relation: "supports" as const,
    sourceRef: "evidence_records/evidence-1",
    provenance: "Diamond evidence record",
    capturedAt: "2026-09-20T00:00:00.000Z",
  },
];

function baseInput() {
  return {
    caseId: "case-1",
    subjectRef: "subject:opaque-1",
    targetingBasis: "reported_conduct" as const,
    allegedConduct: "A documented transaction may conflict with a stated regulatory duty.",
    legalBasisRef: "regulator-rule:section-12",
    jurisdiction: "AU-QLD",
    evidence: supportingEvidence,
    createdByUserId: "human-reviewer-1",
    createdAt: "2026-09-20T00:00:00.000Z",
  };
}

describe("Diamond public accountability case layer", () => {
  it("never treats wealth as a valid targeting basis", () => {
    const packet = compileAccountabilityCase({
      ...baseInput(),
      targetingBasis: "wealth",
    });

    expect(packet.standing).toBe("insufficient_record");
    expect(packet.issues).toContain("prohibited_targeting_basis");
    expect(packet.permittedNextActions).not.toContain("refer_to_lawful_authority");
  });

  it("requires conduct, jurisdiction, legal basis and supporting evidence before human review", () => {
    const packet = compileAccountabilityCase({
      ...baseInput(),
      allegedConduct: "",
      legalBasisRef: null,
      jurisdiction: null,
      evidence: [],
    });

    expect(packet.standing).toBe("insufficient_record");
    expect(packet.issues).toEqual(
      expect.arrayContaining([
        "missing_conduct_statement",
        "missing_supporting_evidence",
        "missing_legal_basis",
        "missing_jurisdiction",
      ]),
    );
  });

  it("preserves counterevidence and blocks referral readiness while it is unresolved", () => {
    const counter = {
      id: "counter-1",
      kind: "counterevidence" as const,
      relation: "contradicts" as const,
      sourceRef: "public-record/counter-1",
      provenance: "Public record supplied by reviewer",
      capturedAt: "2026-09-20T00:01:00.000Z",
    };

    const packet = compileAccountabilityCase({
      ...baseInput(),
      evidence: [...supportingEvidence, counter],
    });

    expect(packet.evidence).toContainEqual(counter);
    expect(packet.issues).toContain("unresolved_counterevidence");
    expect(packet.standing).toBe("insufficient_record");
  });

  it("makes no liability determination even when the record is complete", () => {
    const packet = compileAccountabilityCase(baseInput());

    expect(packet.standing).toBe("ready_for_human_review");
    expect(packet.disposition).toBe("no_determination");
    expect(packet.permittedNextActions).toContain("human_review");
    expect(packet.permittedNextActions).not.toContain("refer_to_lawful_authority");
  });

  it("requires an explicit human referral decision before referral becomes available", () => {
    const packet = compileAccountabilityCase(baseInput());

    expect(assessReferralReadiness(packet, null).ready).toBe(false);

    const held = assessReferralReadiness(packet, {
      reviewerUserId: "reviewer-2",
      reviewedAt: "2026-09-20T00:02:00.000Z",
      disposition: "hold",
      rationale: "Need another source.",
    });
    expect(held.ready).toBe(false);

    const referred = assessReferralReadiness(packet, {
      reviewerUserId: "reviewer-2",
      reviewedAt: "2026-09-20T00:03:00.000Z",
      disposition: "refer",
      rationale: "The packet is complete enough for the competent authority to assess.",
    });
    expect(referred.ready).toBe(true);
    expect(referred.nextActions).toContain("refer_to_lawful_authority");
  });

  it("categorically refuses coercive and guilt-deciding powers", () => {
    for (const action of [
      "declare_guilt",
      "arrest",
      "detain",
      "search_person_or_property",
      "seize_property",
      "sentence",
      "dox",
      "intimidate",
      "retaliate",
    ] as const) {
      expect(FORBIDDEN_ACCOUNTABILITY_ACTIONS.has(action)).toBe(true);
    }
  });
});
