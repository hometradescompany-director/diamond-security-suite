import { describe, expect, it } from "vitest";

import {
  evaluateApproval,
  evaluateReachability,
  effectiveStatus,
  type AuthorisedTarget,
  type TargetStatus,
} from "../model";

const NOW = new Date("2026-09-15T12:00:00.000Z");

function target(overrides: Partial<AuthorisedTarget> = {}): AuthorisedTarget {
  return {
    id: "t1",
    label: "Local synthetic fixture",
    kind: "local_environment",
    exactIdentifier: "localhost/fixture",
    responsibleParty: "owner@example.test",
    authorisationEvidence: "Written owner authorisation recorded 2026-09-14.",
    permittedOperations: ["inventory.dependencies"],
    prohibitedOperations: ["signature.scan_text"],
    startsAt: "2026-09-14T00:00:00.000Z",
    expiresAt: "2026-09-30T00:00:00.000Z",
    rateLimitPerHour: 10,
    environment: "synthetic",
    status: "accepted",
    provenance: "operator-entered",
    claimedBy: "user-a",
    approvedBy: "user-b",
    ...overrides,
  };
}

describe("reachability fails closed", () => {
  it("refuses a target that is not registered at all", () => {
    const result = evaluateReachability(null, "inventory.dependencies", NOW);
    expect(result.reachable).toBe(false);
    if (!result.reachable) expect(result.code).toBe("target_not_registered");
  });

  const nonAccepted: TargetStatus[] = [
    "unknown",
    "claimed",
    "pending",
    "expired",
    "revoked",
    "contradictory",
    "provenance_lost",
  ];
  for (const status of nonAccepted) {
    it(`refuses a target with standing '${status}'`, () => {
      const result = evaluateReachability(target({ status }), "inventory.dependencies", NOW);
      expect(result.reachable).toBe(false);
    });
  }

  it("admits only an accepted target inside its window for a permitted operation", () => {
    const result = evaluateReachability(target(), "inventory.dependencies", NOW);
    expect(result.reachable).toBe(true);
  });

  it("refuses before the window opens", () => {
    const result = evaluateReachability(target(), "inventory.dependencies", new Date("2026-09-13T00:00:00.000Z"));
    expect(result.reachable).toBe(false);
    if (!result.reachable) expect(result.code).toBe("authorisation_not_yet_started");
  });

  it("refuses after the window closes", () => {
    const result = evaluateReachability(target(), "inventory.dependencies", new Date("2026-10-01T00:00:00.000Z"));
    expect(result.reachable).toBe(false);
    if (!result.reachable) expect(result.code).toBe("target_expired");
  });

  it("refuses an unlisted operation even on an accepted target", () => {
    const result = evaluateReachability(target(), "advisory.lookup", NOW);
    expect(result.reachable).toBe(false);
    if (!result.reachable) expect(result.code).toBe("operation_not_permitted");
  });

  it("refuses an explicitly prohibited operation", () => {
    const result = evaluateReachability(
      target({ permittedOperations: ["signature.scan_text"] }),
      "signature.scan_text",
      NOW,
    );
    expect(result.reachable).toBe(false);
    if (!result.reachable) expect(result.code).toBe("operation_explicitly_prohibited");
  });

  it("treats an unreadable window as closed rather than open", () => {
    const result = evaluateReachability(target({ expiresAt: "not-a-date" }), "inventory.dependencies", NOW);
    expect(result.reachable).toBe(false);
  });

  it("reports an accepted-but-elapsed target as expired", () => {
    expect(effectiveStatus(target(), new Date("2026-10-02T00:00:00.000Z"))).toBe("expired");
  });
});

describe("approval requires a distinct, evidenced approver", () => {
  const base = {
    claimedBy: "user-a",
    approverUserId: "user-b",
    approverIsApprover: true,
    approvalEvidence: "Signed owner authorisation, ticket SEC-114.",
    expiresAt: "2026-09-30T00:00:00.000Z",
    singleOwnerBootstrap: false,
    now: NOW,
  };

  it("refuses self-approval without a recorded bootstrap policy", () => {
    const result = evaluateApproval({ ...base, approverUserId: "user-a" });
    expect(result.accepted).toBe(false);
    if (!result.accepted) expect(result.code).toBe("self_approval_refused");
  });

  it("permits self-approval under a recorded bootstrap policy and says so on the record", () => {
    const result = evaluateApproval({ ...base, approverUserId: "user-a", singleOwnerBootstrap: true });
    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.bootstrapUsed).toBe(true);
      expect(result.note).toMatch(/single-owner bootstrap/i);
    }
  });

  it("refuses an approver without the approver role", () => {
    const result = evaluateApproval({ ...base, approverIsApprover: false });
    expect(result.accepted).toBe(false);
    if (!result.accepted) expect(result.code).toBe("approver_role_missing");
  });

  it("refuses approval with no recorded evidence", () => {
    const result = evaluateApproval({ ...base, approvalEvidence: "ok" });
    expect(result.accepted).toBe(false);
    if (!result.accepted) expect(result.code).toBe("approval_evidence_missing");
  });

  it("refuses acceptance into an already-closed window", () => {
    const result = evaluateApproval({ ...base, expiresAt: "2026-09-01T00:00:00.000Z" });
    expect(result.accepted).toBe(false);
    if (!result.accepted) expect(result.code).toBe("acceptance_already_expired");
  });

  it("accepts a distinct evidenced approver without claiming a bootstrap", () => {
    const result = evaluateApproval(base);
    expect(result.accepted).toBe(true);
    if (result.accepted) expect(result.bootstrapUsed).toBe(false);
  });
});
