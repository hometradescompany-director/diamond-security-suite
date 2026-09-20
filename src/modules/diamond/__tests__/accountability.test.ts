import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_ACCOUNTABILITY_ACTIONS,
  assessAccountabilityEvidence,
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

describe("Diamond accountability epistemics", () => {
  it("treats firsthand testimony as evidence without pretending it is independent corroboration", () => {
    const assessment = assessAccountabilityEvidence([
      {
        id: "statement-1",
        kind: "human_statement",
        relation: "supports",
        sourceRef: "statement/participant-1",
        provenance: "Recorded participant statement",
        capturedAt: "2026-09-20T03:00:00.000Z",
        origin: "firsthand_participant_testimony",
        directness: "direct",
        sourceGroup: "participant-1",
      },
    ]);

    expect(assessment.hasFirsthandSupport).toBe(true);
    expect(assessment.investigationStanding).toBe("supported_lead");
    expect(assessment.externalAssertionStanding).toBe("attribute_only");
    expect(assessment.independentSupportingSourceGroups).toBe(1);
  });

  it("counts convergent independent source groups rather than raw record volume", () => {
    const assessment = assessAccountabilityEvidence([
      {
        id: "statement-1",
        kind: "human_statement",
        relation: "supports",
        sourceRef: "statement/witness-1",
        provenance: "Witness statement",
        capturedAt: "2026-09-20T03:00:00.000Z",
        origin: "firsthand_witness_testimony",
        sourceGroup: "witness-1",
      },
      {
        id: "court-1",
        kind: "external_public_record",
        relation: "supports",
        sourceRef: "court/record-1",
        provenance: "Court record",
        capturedAt: "2026-09-20T03:01:00.000Z",
        origin: "court_record",
        sourceGroup: "court-record-1",
      },
    ]);

    expect(assessment.investigationStanding).toBe("corroborated");
    expect(assessment.externalAssertionStanding).toBe("independently_supported");
    expect(assessment.independentSupportingSourceGroups).toBe(2);
  });

  it("does not manufacture independence from multiple records in one source chain", () => {
    const assessment = assessAccountabilityEvidence([
      {
        id: "article-1",
        kind: "external_public_record",
        relation: "supports",
        sourceRef: "news/article-1",
        provenance: "Article derived from filing A",
        capturedAt: "2026-09-20T03:00:00.000Z",
        origin: "journalistic_record",
        sourceGroup: "filing-a",
      },
      {
        id: "article-2",
        kind: "external_public_record",
        relation: "supports",
        sourceRef: "news/article-2",
        provenance: "Second article derived from filing A",
        capturedAt: "2026-09-20T03:02:00.000Z",
        origin: "journalistic_record",
        sourceGroup: "filing-a",
      },
    ]);

    expect(assessment.supportingEvidenceCount).toBe(2);
    expect(assessment.independentSupportingSourceGroups).toBe(1);
    expect(assessment.investigationStanding).toBe("supported_lead");
    expect(assessment.externalAssertionStanding).toBe("attribute_only");
  });

  it("keeps contradictions visible instead of averaging them away", () => {
    const assessment = assessAccountabilityEvidence([
      {
        id: "support-1",
        kind: "external_public_record",
        relation: "supports",
        sourceRef: "record/support-1",
        provenance: "Supporting record",
        capturedAt: "2026-09-20T03:00:00.000Z",
        sourceGroup: "support-source",
      },
      {
        id: "counter-1",
        kind: "counterevidence",
        relation: "contradicts",
        sourceRef: "record/counter-1",
        provenance: "Contradictory record",
        capturedAt: "2026-09-20T03:01:00.000Z",
        sourceGroup: "counter-source",
      },
    ]);

    expect(assessment.investigationStanding).toBe("contested");
    expect(assessment.externalAssertionStanding).toBe("attribute_only");
    expect(assessment.contradictingEvidenceCount).toBe(1);
  });

  it("treats missing records as non-dispositive rather than innocence or concealment", () => {
    const assessment = assessAccountabilityEvidence([], [
      {
        kind: "searched_no_adequate_match",
        detail: "No adequate corporate filing located in the searched period.",
        recordedAt: "2026-09-20T03:00:00.000Z",
      },
      {
        kind: "deleted_when_evidenced",
        detail: "A source record is independently evidenced as deleted.",
        recordedAt: "2026-09-20T03:01:00.000Z",
      },
    ]);

    expect(assessment.investigationStanding).toBe("unsubstantiated_lead");
    expect(assessment.externalAssertionStanding).toBe("hold");
    expect(assessment.absenceInterpretation).toBe("non_dispositive");
    expect(assessment.typedAbsenceCount).toBe(2);
    expect(assessment.legalClearance).toBe("not_assessed");
  });

  it("does not assume source independence when sourceGroup is missing", () => {
    const assessment = assessAccountabilityEvidence([
      {
        id: "record-unknown-lineage",
        kind: "external_public_record",
        relation: "supports",
        sourceRef: "archive/record",
        provenance: "Public archive result with unresolved lineage",
        capturedAt: "2026-09-20T03:00:00.000Z",
      },
    ]);

    expect(assessment.supportingRefsWithUnknownIndependence).toBe(1);
    expect(assessment.independentSupportingSourceGroups).toBe(0);
    expect(assessment.externalAssertionStanding).toBe("attribute_only");
  });
});
