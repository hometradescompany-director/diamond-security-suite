export const SEQ_DISCOVERY_CONTRACT = "SeqDiscoveryReference/v1" as const;
const OPAQUE_REF = /^[a-z0-9_:-]{8,128}$/;

export interface SeqDiscoveryReference {
  readonly contract: typeof SEQ_DISCOVERY_CONTRACT;
  readonly sourceRef: string;
  readonly subjectRef: string;
  readonly evidenceRefs: readonly string[];
  readonly observedAt: string;
}

export type SeqDiscoveryReview =
  | { readonly admissibleAsEvidenceInput: true; readonly value: SeqDiscoveryReference; readonly grantsAuthority: false }
  | { readonly admissibleAsEvidenceInput: false; readonly code: "invalid_contract" | "invalid_reference" | "evidence_missing" | "invalid_time"; readonly grantsAuthority: false };

/**
 * Accepts SEQ Maps references only as provenance/evidence input.
 * Discovery is never execution authority and never creates an authorised target.
 */
export function reviewSeqDiscoveryReference(value: SeqDiscoveryReference): SeqDiscoveryReview {
  if (value.contract !== SEQ_DISCOVERY_CONTRACT)
    return { admissibleAsEvidenceInput: false, code: "invalid_contract", grantsAuthority: false };
  if (![value.sourceRef, value.subjectRef, ...value.evidenceRefs].every(ref => OPAQUE_REF.test(ref)))
    return { admissibleAsEvidenceInput: false, code: "invalid_reference", grantsAuthority: false };
  if (value.evidenceRefs.length === 0)
    return { admissibleAsEvidenceInput: false, code: "evidence_missing", grantsAuthority: false };
  if (!Number.isFinite(Date.parse(value.observedAt)))
    return { admissibleAsEvidenceInput: false, code: "invalid_time", grantsAuthority: false };
  return {
    admissibleAsEvidenceInput: true,
    value: Object.freeze({ ...value, evidenceRefs: Object.freeze([...value.evidenceRefs]) }),
    grantsAuthority: false,
  };
}
