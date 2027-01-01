import { describe, expect, it } from "vitest";

import { admit } from "../../../modules/command-broker/broker";
import {
  ATLAS_DIAMOND_HANDOFF_CONTRACT,
  reviewAtlasDiamondHandoff,
  type AtlasDiamondHandoff,
} from "../handoff";

const NOW = new Date("2026-09-20T04:45:00.000Z");

const handoff = (over: Partial<AtlasDiamondHandoff> = {}): AtlasDiamondHandoff => ({
  contract: ATLAS_DIAMOND_HANDOFF_CONTRACT,
  handoffRef: "handoff:metro_01",
  targetRef: "target:atlas_01",
  operationId: "inventory.dependencies",
  evidenceRefs: ["receipt:atlas_01"],
  authorityRef: "authority:atlas_01",
  issuedAt: "2026-09-20T04:40:00.000Z",
  expiresAt: "2026-09-20T05:00:00.000Z",
  ...over,
});

describe("AtlasDiamondHandoff/v1", () => {
  it("admits a bounded handoff only for local review", () => {
    const review = reviewAtlasDiamondHandoff(handoff(), NOW);
    expect(review.admissibleForLocalReview).toBe(true);
    if (review.admissibleForLocalReview) {
      expect(review.note).toMatch(/independently resolve an accepted local target/i);
      expect("status" in review.handoff).toBe(false);
      expect("permittedOperations" in review.handoff).toBe(false);
    }
  });

  it("does not let a valid Atlas handoff bypass Diamond's local target register", () => {
    expect(reviewAtlasDiamondHandoff(handoff(), NOW).admissibleForLocalReview).toBe(true);

    const broker = admit({
      operationId: "inventory.dependencies",
      parameters: {
        manifestPath: "package.json",
        manifestContent: '{"dependencies":{}}',
        ecosystem: "npm",
      },
      target: null,
      invocationsInLastHour: 0,
      emergencyStopEngaged: false,
      now: NOW,
    });

    expect(broker).toEqual(
      expect.objectContaining({
        admitted: false,
        code: "target_not_registered",
      }),
    );
  });

  it("refuses unknown operations, missing evidence and expired windows", () => {
    expect(
      reviewAtlasDiamondHandoff(handoff({ operationId: "shell.exec" }), NOW),
    ).toEqual(expect.objectContaining({ admissibleForLocalReview: false, code: "operation_not_catalogued" }));

    expect(
      reviewAtlasDiamondHandoff(handoff({ evidenceRefs: [] }), NOW),
    ).toEqual(expect.objectContaining({ admissibleForLocalReview: false, code: "evidence_missing" }));

    expect(
      reviewAtlasDiamondHandoff(
        handoff({
          issuedAt: "2026-09-20T03:00:00.000Z",
          expiresAt: "2026-09-20T04:00:00.000Z",
        }),
        NOW,
      ),
    ).toEqual(expect.objectContaining({ admissibleForLocalReview: false, code: "expired" }));
  });

  it.each([
    { handoffRef: "short" },
    { targetRef: "person@example.com" },
    { authorityRef: "Jane Smith" },
    { evidenceRefs: ["../../secret"] },
  ])("refuses non-opaque cross-boundary refs: %o", (over) => {
    expect(reviewAtlasDiamondHandoff(handoff(over), NOW)).toEqual(
      expect.objectContaining({ admissibleForLocalReview: false, code: "invalid_reference" }),
    );
  });
});
