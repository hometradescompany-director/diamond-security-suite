import { describe, expect, it } from "vitest";
import { reviewSeqDiscoveryReference, SEQ_DISCOVERY_CONTRACT } from "../seq-discovery";

describe("SEQ discovery federation boundary", () => {
  it("accepts attributable discovery only as evidence input", () => {
    const result = reviewSeqDiscoveryReference({
      contract: SEQ_DISCOVERY_CONTRACT,
      sourceRef: "source:qld:cadastre",
      subjectRef: "parcel:opaque_01",
      evidenceRefs: ["evidence:seq_01"],
      observedAt: "2026-10-07T03:00:00.000Z",
    });
    expect(result.admissibleAsEvidenceInput).toBe(true);
    expect(result.grantsAuthority).toBe(false);
  });

  it("refuses evidence-free discovery", () => {
    const result = reviewSeqDiscoveryReference({
      contract: SEQ_DISCOVERY_CONTRACT,
      sourceRef: "source:qld:cadastre",
      subjectRef: "parcel:opaque_01",
      evidenceRefs: [],
      observedAt: "2026-10-07T03:00:00.000Z",
    });
    expect(result).toMatchObject({ admissibleAsEvidenceInput: false, code: "evidence_missing", grantsAuthority: false });
  });
});
