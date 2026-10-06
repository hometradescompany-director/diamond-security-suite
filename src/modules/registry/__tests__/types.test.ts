import { describe, expect, it } from "vitest";
import { claimIsTimeValid, sourceCanSupport, type ClaimRecord, type SourceRecord } from "../types";

const source: SourceRecord = {
  id: "source:test",
  name: "Test authority",
  publisher: "Test publisher",
  kind: "government",
  authority: "authoritative",
  canonicalUrl: "https://example.invalid/source",
  declaredCapabilities: ["lookup"],
  standing: "accepted",
};

const claim: ClaimRecord = {
  id: "claim:test",
  subjectRef: "property:test",
  predicate: "governed_by",
  objectRef: "authority:test",
  evidence: [{ sourceId: source.id, observedAt: "2026-10-01T00:00:00Z" }],
  authorityRef: "authority:test",
  validFrom: "2026-10-01T00:00:00Z",
  validTo: "2026-11-01T00:00:00Z",
  confidence: 0.9,
};

describe("registry contracts", () => {
  it("requires accepted standing before authority can support a claim", () => {
    expect(sourceCanSupport(source, "official")).toBe(true);
    expect(sourceCanSupport({ ...source, standing: "candidate" }, "official")).toBe(false);
  });

  it("keeps temporal validity explicit", () => {
    expect(claimIsTimeValid(claim, "2026-10-15T00:00:00Z")).toBe(true);
    expect(claimIsTimeValid(claim, "2026-12-01T00:00:00Z")).toBe(false);
  });
});
