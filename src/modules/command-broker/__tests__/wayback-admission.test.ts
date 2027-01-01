import { describe, expect, it } from "vitest";
import type { AuthorisedTarget } from "../../identity-and-authorisation/model";
import { WAYBACK_IMPORT_OPERATION } from "../../historical-trust/wayback";
import { admit, type BrokerRequest } from "../broker";
import { findOperation } from "../operations";

const target: AuthorisedTarget = {
  id: "fixture-target",
  label: "Synthetic site",
  kind: "service",
  exactIdentifier: "https://example.com/",
  responsibleParty: "fixture owner",
  authorisationEvidence: "Synthetic permission for metadata import.",
  permittedOperations: [WAYBACK_IMPORT_OPERATION],
  prohibitedOperations: [],
  startsAt: "2026-12-01T00:00:00Z",
  expiresAt: "2027-02-01T00:00:00Z",
  rateLimitPerHour: 2,
  environment: "synthetic",
  status: "accepted",
  provenance: "fixture only",
  claimedBy: "claimant",
  approvedBy: "approver",
};
const parameters = {
  requestedTimestamp: "20200101000000",
  metadataJson: '{"archived_snapshots":{}}',
};
function request(overrides: Partial<BrokerRequest> = {}) {
  return admit({
    operationId: WAYBACK_IMPORT_OPERATION,
    target,
    parameters,
    invocationsInLastHour: 0,
    emergencyStopEngaged: false,
    now: new Date("2027-01-01T04:00:00Z"),
    ...overrides,
  });
}
describe("fixed Wayback import broker admission", () => {
  it("catalogues only a local, zero sword-tier operation", () => {
    const operation = findOperation(WAYBACK_IMPORT_OPERATION);
    expect(operation?.reachesNetwork).toBe(false);
    expect(operation?.maxSwordTierRank).toBe(0);
    expect(request().admitted).toBe(true);
  });
  it("preserves registration, permission, revocation and expiry gates", () => {
    for (const entry of [
      null,
      { ...target, status: "claimed" as const },
      { ...target, status: "revoked" as const },
      { ...target, expiresAt: "2026-12-31T00:00:00Z" },
      { ...target, permittedOperations: [] },
      { ...target, prohibitedOperations: [WAYBACK_IMPORT_OPERATION] },
    ]) expect(request({ target: entry }).admitted).toBe(false);
  });
  it("rejects private, unscoped and noncanonical targets before handling metadata", () => {
    for (const entry of [
      { ...target, kind: "hostname" as const },
      { ...target, exactIdentifier: "https://example.com" },
      { ...target, exactIdentifier: "https://example.com/?token=synthetic" },
      { ...target, exactIdentifier: "https://127.0.0.1/" },
    ]) {
      const result = request({ target: entry });
      expect(result.admitted).toBe(false);
      if (!result.admitted) expect(result.code).toBe("historical_scope_rejected");
    }
  });
  it("preserves the rate and explicit emergency-stop gates", () => {
    expect(request({ invocationsInLastHour: 2 }).admitted).toBe(false);
    expect(request({ emergencyStopEngaged: true }).admitted).toBe(false);
  });
  it("refuses unknown parameters, URL overrides, invalid times and oversized metadata", () => {
    for (const value of [
      { ...parameters, url: "https://other.example/" },
      { ...parameters, requestedTimestamp: "20260230000000" },
      { ...parameters, metadataJson: "x".repeat(16_385) },
    ]) expect(request({ parameters: value }).admitted).toBe(false);
  });
});
