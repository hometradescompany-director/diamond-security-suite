// Diamond — public accountability case layer.
//
// This module is deliberately a derived view over existing Diamond findings,
// evidence and audit records. It owns no canonical evidence and grants no
// investigative or coercive authority.
//
// Its job is narrower: preserve a fair evidentiary path from observed conduct
// to a human-reviewable referral packet while refusing identity/status-based
// targeting and every form of autonomous criminal-justice decision.

export type AccountabilityTargetingBasis =
  | "reported_conduct"
  | "documented_transaction"
  | "security_finding"
  | "regulatory_notice"
  | "public_record_lead"
  | "wealth"
  | "political_viewpoint"
  | "protected_characteristic"
  | "personal_grudge";

export const PROHIBITED_TARGETING_BASES: ReadonlySet<AccountabilityTargetingBasis> = new Set([
  "wealth",
  "political_viewpoint",
  "protected_characteristic",
  "personal_grudge",
]);

export type AccountabilityEvidenceKind =
  | "diamond_finding"
  | "diamond_evidence_record"
  | "audit_event"
  | "external_public_record"
  | "human_statement"
  | "counterevidence";

export type AccountabilityEvidenceOrigin =
  | "firsthand_participant_testimony"
  | "firsthand_witness_testimony"
  | "official_record"
  | "court_record"
  | "corporate_record"
  | "financial_record"
  | "journalistic_record"
  | "technical_record"
  | "other_record";

export type EvidenceDirectness = "direct" | "indirect" | "unknown";
export type EvidenceRelation = "supports" | "contradicts" | "context";

export interface AccountabilityEvidenceRef {
  /** Existing stable evidence id or external source reference. */
  id: string;
  kind: AccountabilityEvidenceKind;
  relation: EvidenceRelation;
  /** Opaque reference to the source. Do not copy source bodies into this view. */
  sourceRef: string;
  provenance: string;
  capturedAt: string;
  /** Optional integrity value supplied by the evidence owner. */
  integrityDigest?: string;
  /**
   * What kind of source produced the evidence. Firsthand testimony is evidence;
   * it is not silently downgraded because organised wrongdoing may avoid neat records.
   */
  origin?: AccountabilityEvidenceOrigin;
  /**
   * Directness is about the source's relationship to the asserted event, not
   * whether Diamond believes the allegation.
   */
  directness?: EvidenceDirectness;
  /**
   * Stable grouping for independence analysis. Two records derived from the
   * same witness, file, database or reporting chain must share a sourceGroup.
   * Missing sourceGroup means independence is unknown, never assumed.
   */
  sourceGroup?: string;
}

export type AccountabilityAbsenceKind =
  | "not_searched"
  | "searched_no_adequate_match"
  | "inaccessible"
  | "not_retained"
  | "cannot_locate"
  | "outside_scope"
  | "deleted_when_evidenced"
  | "superseded"
  | "corrupted"
  | "provenance_lost"
  | "status_unknown";

export interface AccountabilityAbsence {
  kind: AccountabilityAbsenceKind;
  detail: string;
  recordedAt: string;
}

export type InvestigationEvidenceStanding =
  | "unsubstantiated_lead"
  | "supported_lead"
  | "corroborated"
  | "contested";

export type ExternalAssertionStanding =
  | "hold"
  | "attribute_only"
  | "independently_supported";

export interface AccountabilityEpistemicAssessment {
  investigationStanding: InvestigationEvidenceStanding;
  externalAssertionStanding: ExternalAssertionStanding;
  supportingEvidenceCount: number;
  contradictingEvidenceCount: number;
  independentSupportingSourceGroups: number;
  independentContradictingSourceGroups: number;
  supportingRefsWithUnknownIndependence: number;
  hasFirsthandSupport: boolean;
  typedAbsenceCount: number;
  /**
   * Absence is non-dispositive: missing records do not prove innocence and do
   * not prove concealment. A separately evidenced deletion can establish only
   * the deletion event unless other evidence supports the underlying conduct.
   */
  absenceInterpretation: "non_dispositive";
  /** This policy layer never performs legal or defamation clearance. */
  legalClearance: "not_assessed";
  notes: readonly string[];
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function independentGroups(
  evidence: readonly AccountabilityEvidenceRef[],
): Set<string> {
  return new Set(
    evidence
      .map((item) => clean(item.sourceGroup))
      .filter((value): value is string => value !== null),
  );
}

const FIRSTHAND_ORIGINS: ReadonlySet<AccountabilityEvidenceOrigin> = new Set([
  "firsthand_participant_testimony",
  "firsthand_witness_testimony",
]);

/**
 * Separate the threshold for continuing an inquiry from the threshold for
 * making an external factual assertion.
 *
 * This is intentionally conservative in both directions:
 * - a firsthand statement can support an investigative lead even when no tidy
 *   paper trail exists;
 * - repeated records from the same source chain do not become "independent"
 *   merely because there are several of them;
 * - typed absence is never auto-converted into innocence or concealment;
 * - contradictory evidence is preserved rather than averaged away.
 */
export function assessAccountabilityEvidence(
  evidence: readonly AccountabilityEvidenceRef[],
  absences: readonly AccountabilityAbsence[] = [],
): AccountabilityEpistemicAssessment {
  const supporting = evidence.filter((item) => item.relation === "supports");
  const contradicting = evidence.filter((item) => item.relation === "contradicts");
  const supportGroups = independentGroups(supporting);
  const contradictionGroups = independentGroups(contradicting);
  const unknownSupportIndependence = supporting.filter((item) => !clean(item.sourceGroup)).length;
  const hasFirsthandSupport = supporting.some(
    (item) => item.origin !== undefined && FIRSTHAND_ORIGINS.has(item.origin),
  );

  let investigationStanding: InvestigationEvidenceStanding;
  if (supporting.length === 0) {
    investigationStanding = "unsubstantiated_lead";
  } else if (contradicting.length > 0) {
    investigationStanding = "contested";
  } else if (supportGroups.size >= 2) {
    investigationStanding = "corroborated";
  } else {
    investigationStanding = "supported_lead";
  }

  let externalAssertionStanding: ExternalAssertionStanding;
  if (supporting.length === 0) {
    externalAssertionStanding = "hold";
  } else if (contradicting.length > 0) {
    externalAssertionStanding = "attribute_only";
  } else if (supportGroups.size >= 2) {
    externalAssertionStanding = "independently_supported";
  } else {
    externalAssertionStanding = "attribute_only";
  }

  const notes: string[] = [];

  if (hasFirsthandSupport) {
    notes.push(
      "Firsthand participant or witness testimony is preserved as evidence and may support continued investigation; it is not automatically treated as independent corroboration.",
    );
  }

  if (unknownSupportIndependence > 0) {
    notes.push(
      "One or more supporting references have no sourceGroup, so Diamond does not assume they are independent.",
    );
  }

  if (contradicting.length > 0) {
    notes.push(
      "Contradictory evidence keeps the matter contested and must remain visible to human reviewers.",
    );
  }

  if (absences.length > 0) {
    notes.push(
      "Typed absences are preserved as unknowns or bounded observations; missing records are neither automatic innocence nor automatic evidence of concealment.",
    );
  }

  if (absences.some((absence) => absence.kind === "deleted_when_evidenced")) {
    notes.push(
      "An evidenced deletion can establish that a deletion occurred, but does not by itself establish the underlying alleged conduct.",
    );
  }

  notes.push(
    "This assessment is evidentiary triage only. It does not determine guilt, civil liability, legal sufficiency, or publication/defamation clearance.",
  );

  return {
    investigationStanding,
    externalAssertionStanding,
    supportingEvidenceCount: supporting.length,
    contradictingEvidenceCount: contradicting.length,
    independentSupportingSourceGroups: supportGroups.size,
    independentContradictingSourceGroups: contradictionGroups.size,
    supportingRefsWithUnknownIndependence: unknownSupportIndependence,
    hasFirsthandSupport,
    typedAbsenceCount: absences.length,
    absenceInterpretation: "non_dispositive",
    legalClearance: "not_assessed",
    notes,
  };
}

export interface AccountabilityCaseInput {
  caseId: string;
  /** Opaque subject reference. Identity details remain in their authoritative system. */
  subjectRef: string;
  targetingBasis: AccountabilityTargetingBasis;
  /** Conduct under review, stated descriptively rather than as a guilt conclusion. */
  allegedConduct: string;
  /** Citation/reference to the rule, duty or law supplied by a human investigator. */
  legalBasisRef?: string | null;
  /** Jurisdiction supplied by a human investigator. */
  jurisdiction?: string | null;
  evidence: readonly AccountabilityEvidenceRef[];
  absences?: readonly AccountabilityAbsence[];
  createdByUserId: string;
  createdAt: string;
}

export type AccountabilityCaseStanding =
  | "insufficient_record"
  | "ready_for_human_review";

export type AccountabilityReviewIssue =
  | "prohibited_targeting_basis"
  | "missing_subject_reference"
  | "missing_conduct_statement"
  | "missing_supporting_evidence"
  | "missing_legal_basis"
  | "missing_jurisdiction"
  | "unresolved_counterevidence";

export interface AccountabilityCasePacket {
  caseId: string;
  subjectRef: string;
  targetingBasis: AccountabilityTargetingBasis;
  allegedConduct: string;
  legalBasisRef: string | null;
  jurisdiction: string | null;
  evidence: readonly AccountabilityEvidenceRef[];
  absences: readonly AccountabilityAbsence[];
  standing: AccountabilityCaseStanding;
  issues: readonly AccountabilityReviewIssue[];
  createdByUserId: string;
  createdAt: string;
  /** Explicit reminder for every downstream renderer/exporter. */
  disposition: "no_determination";
  permittedNextActions: readonly AccountabilityNextAction[];
}

export type AccountabilityNextAction =
  | "seek_more_evidence"
  | "human_review"
  | "refer_to_lawful_authority"
  | "close_case";

export type ForbiddenAccountabilityAction =
  | "declare_guilt"
  | "arrest"
  | "detain"
  | "search_person_or_property"
  | "seize_property"
  | "sentence"
  | "blacklist"
  | "dox"
  | "intimidate"
  | "retaliate"
  | "target_by_wealth"
  | "target_by_political_viewpoint"
  | "target_by_protected_characteristic";

export const FORBIDDEN_ACCOUNTABILITY_ACTIONS: ReadonlyMap<ForbiddenAccountabilityAction, string> =
  new Map([
    ["declare_guilt", "Diamond compiles evidence; it does not decide criminal or civil liability."],
    ["arrest", "Arrest authority belongs only to lawful human authorities under applicable law."],
    ["detain", "Diamond has no detention authority."],
    ["search_person_or_property", "Diamond cannot authorise or conduct coercive searches."],
    ["seize_property", "Diamond cannot authorise or conduct seizure."],
    ["sentence", "Diamond cannot impose punishment or sentence."],
    ["blacklist", "Diamond cannot impose extra-legal exclusion as a substitute for due process."],
    ["dox", "Diamond must not publish private identifying information to pressure a subject."],
    ["intimidate", "Diamond must not threaten a subject or witness."],
    ["retaliate", "Diamond must not punish reporting, disagreement or refusal."],
    ["target_by_wealth", "Wealth is not evidence of misconduct and may not be used as a targeting basis."],
    ["target_by_political_viewpoint", "Political viewpoint may not be used as a targeting basis."],
    ["target_by_protected_characteristic", "Protected characteristics may not be used as a targeting basis."],
  ]);

export function compileAccountabilityCase(input: AccountabilityCaseInput): AccountabilityCasePacket {
  const issues: AccountabilityReviewIssue[] = [];
  const subjectRef = clean(input.subjectRef) ?? "";
  const allegedConduct = clean(input.allegedConduct) ?? "";
  const legalBasisRef = clean(input.legalBasisRef);
  const jurisdiction = clean(input.jurisdiction);

  if (PROHIBITED_TARGETING_BASES.has(input.targetingBasis)) issues.push("prohibited_targeting_basis");
  if (!subjectRef) issues.push("missing_subject_reference");
  if (!allegedConduct) issues.push("missing_conduct_statement");
  if (!input.evidence.some((e) => e.relation === "supports")) issues.push("missing_supporting_evidence");
  if (!legalBasisRef) issues.push("missing_legal_basis");
  if (!jurisdiction) issues.push("missing_jurisdiction");
  if (input.evidence.some((e) => e.relation === "contradicts")) issues.push("unresolved_counterevidence");

  const standing: AccountabilityCaseStanding =
    issues.length === 0 ? "ready_for_human_review" : "insufficient_record";

  const permittedNextActions: AccountabilityNextAction[] =
    standing === "ready_for_human_review"
      ? ["human_review", "seek_more_evidence", "close_case"]
      : ["seek_more_evidence", "close_case"];

  return {
    caseId: input.caseId,
    subjectRef,
    targetingBasis: input.targetingBasis,
    allegedConduct,
    legalBasisRef,
    jurisdiction,
    evidence: [...input.evidence],
    absences: [...(input.absences ?? [])],
    standing,
    issues,
    createdByUserId: input.createdByUserId,
    createdAt: input.createdAt,
    disposition: "no_determination",
    permittedNextActions,
  };
}

export interface HumanAccountabilityReview {
  reviewerUserId: string;
  reviewedAt: string;
  disposition: "refer" | "hold" | "close";
  rationale: string;
}

/**
 * Referral readiness is a completeness decision, not a guilt decision.
 * A packet may be referred only after an explicit human review says "refer".
 */
export function assessReferralReadiness(
  packet: AccountabilityCasePacket,
  review: HumanAccountabilityReview | null,
): { ready: boolean; reason: string; nextActions: readonly AccountabilityNextAction[] } {
  if (packet.standing !== "ready_for_human_review") {
    return {
      ready: false,
      reason: "The evidentiary record is incomplete or contains unresolved counterevidence.",
      nextActions: packet.permittedNextActions,
    };
  }

  if (!review) {
    return {
      ready: false,
      reason: "A human review is required before any referral can be made.",
      nextActions: ["human_review", "seek_more_evidence", "close_case"],
    };
  }

  if (review.disposition !== "refer") {
    return {
      ready: false,
      reason: `Human review disposition is '${review.disposition}', not 'refer'.`,
      nextActions: review.disposition === "close" ? ["close_case"] : ["seek_more_evidence", "human_review", "close_case"],
    };
  }

  if (!clean(review.rationale)) {
    return {
      ready: false,
      reason: "A referral requires a recorded human rationale.",
      nextActions: ["human_review", "close_case"],
    };
  }

  return {
    ready: true,
    reason: "A complete packet has an explicit human referral decision. Diamond still makes no liability determination.",
    nextActions: ["refer_to_lawful_authority", "close_case"],
  };
}

export function accountabilityActionIsForbidden(action: string): action is ForbiddenAccountabilityAction {
  return FORBIDDEN_ACCOUNTABILITY_ACTIONS.has(action as ForbiddenAccountabilityAction);
}
