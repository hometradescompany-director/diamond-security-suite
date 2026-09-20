import { describe, expect, it } from "vitest";

import type { AuthorisedTarget } from "../../identity-and-authorisation/model";
import { admit, boundOutput, MAX_OUTPUT_BYTES } from "../broker";
import { OPERATIONS, findOperation } from "../operations";

const NOW = new Date("2026-09-15T12:00:00.000Z");

const acceptedTarget: AuthorisedTarget = {
  id: "t1",
  label: "Synthetic fixture",
  kind: "local_environment",
  exactIdentifier: "localhost/fixture",
  responsibleParty: "owner@example.test",
  authorisationEvidence: "Recorded owner authorisation.",
  permittedOperations: OPERATIONS.map((operation) => operation.id),
  prohibitedOperations: [],
  startsAt: "2026-09-14T00:00:00.000Z",
  expiresAt: "2026-09-30T00:00:00.000Z",
  rateLimitPerHour: 3,
  environment: "synthetic",
  status: "accepted",
  provenance: "operator-entered",
  claimedBy: "user-a",
  approvedBy: "user-b",
};

function request(overrides: Partial<Parameters<typeof admit>[0]> = {}) {
  return admit({
    operationId: "posture.record_observation",
    parameters: {
      title: "Backups untested",
      observation: "Operator reports backups have never been restored.",
      severity: "medium",
      confidence: 0.4,
      remediation: "Perform a restore drill.",
    },
    target: acceptedTarget,
    invocationsInLastHour: 0,
    emergencyStopEngaged: false,
    now: NOW,
    ...overrides,
  });
}

describe("the broker admits nothing it was not told to admit", () => {
  it("refuses an operation that is not in the catalogue", () => {
    const decision = request({ operationId: "rm -rf /" });
    expect(decision.admitted).toBe(false);
    if (!decision.admitted) expect(decision.code).toBe("operation_not_catalogued");
  });

  it("refuses when no target is supplied", () => {
    const decision = request({ target: null });
    expect(decision.admitted).toBe(false);
    if (!decision.admitted) expect(decision.code).toBe("target_not_registered");
  });

  it("refuses when the target is merely claimed", () => {
    const decision = request({ target: { ...acceptedTarget, status: "claimed" } });
    expect(decision.admitted).toBe(false);
    if (!decision.admitted) expect(decision.code).toBe("target_not_accepted");
  });

  it("refuses parameters that do not match the operation schema", () => {
    const decision = request({ parameters: { title: "x" } });
    expect(decision.admitted).toBe(false);
    if (!decision.admitted) expect(decision.code).toBe("parameters_rejected");
  });

  it("refuses once the hourly ceiling is reached", () => {
    const decision = request({ invocationsInLastHour: 3 });
    expect(decision.admitted).toBe(false);
    if (!decision.admitted) expect(decision.code).toBe("rate_limit_exceeded");
  });

  it("refuses everything while the emergency stop is engaged", () => {
    const decision = request({ emergencyStopEngaged: true });
    expect(decision.admitted).toBe(false);
    if (!decision.admitted) expect(decision.code).toBe("emergency_stop_engaged");
  });

  it("admits a catalogued, schema-valid operation on an accepted target", () => {
    const decision = request();
    expect(decision.admitted).toBe(true);
  });
});

describe("the operation catalogue stays bounded", () => {
  it("declares no operation above the simulated-technique tier", () => {
    for (const operation of OPERATIONS) {
      expect(operation.maxSwordTierRank).toBeLessThanOrEqual(3);
    }
  });

  it("exposes no operation that accepts a free-form command", () => {
    for (const operation of OPERATIONS) {
      const shape = JSON.stringify(Object.keys((operation.schema as never as { shape: object }).shape ?? {}));
      expect(shape).not.toMatch(/command|shell|exec|script|argv/i);
    }
  });

  it("has a definition for every advertised id", () => {
    for (const operation of OPERATIONS) {
      expect(findOperation(operation.id)).toBeDefined();
    }
  });

  it("keeps SBOM operations local and fixed-shape", () => {
    const inventory = findOperation("sbom.inventory");
    const compare = findOperation("sbom.compare");
    expect(inventory?.reachesNetwork).toBe(false);
    expect(compare?.reachesNetwork).toBe(false);
    expect(inventory?.blastRadius).toBe("read_only_local");
    expect(compare?.blastRadius).toBe("read_only_local");
    expect(inventory?.schema.safeParse({ format: "auto", documentName: "bom.json", content: "{}" }).success).toBe(true);
    expect(compare?.schema.safeParse({
      format: "auto",
      baselineName: "before.json",
      baselineContent: "{}",
      currentName: "after.json",
      currentContent: "{}",
    }).success).toBe(true);
  });

  it("keeps CVE enrichment fixed-shape and read-only", () => {
    const operation = findOperation("intelligence.enrich_cve");
    expect(operation).toBeDefined();
    expect(operation?.blastRadius).toBe("read_only_remote");
    expect(operation?.maxSwordTierRank).toBe(0);
    expect(operation?.schema.safeParse({ cve: "CVE-2024-12345" }).success).toBe(true);
    expect(operation?.schema.safeParse({ cve: "not-a-cve" }).success).toBe(false);
  });

});

describe("output is bounded and says when it was cut", () => {
  it("passes small output through untouched", () => {
    const result = boundOutput("hello");
    expect(result.truncated).toBe(false);
    expect(result.output).toBe("hello");
  });

  it("marks oversized output as truncated rather than trimming silently", () => {
    const result = boundOutput("x".repeat(MAX_OUTPUT_BYTES + 10));
    expect(result.truncated).toBe(true);
    expect(result.output).toMatch(/truncated/);
  });
});
