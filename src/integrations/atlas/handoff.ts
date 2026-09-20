import { findOperation } from "../../modules/command-broker/operations";

export const ATLAS_DIAMOND_HANDOFF_CONTRACT = "AtlasDiamondHandoff/v1" as const;
export const OPAQUE_FEDERATION_REF = /^[a-z0-9_:-]{8,128}$/;

export interface AtlasDiamondHandoff {
  readonly contract: typeof ATLAS_DIAMOND_HANDOFF_CONTRACT;
  readonly handoffRef: string;
  readonly targetRef: string;
  readonly operationId: string;
  readonly evidenceRefs: readonly string[];
  readonly authorityRef: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
}

export type AtlasDiamondHandoffReview =
  | {
      readonly admissibleForLocalReview: true;
      readonly handoff: AtlasDiamondHandoff;
      readonly note: string;
    }
  | {
      readonly admissibleForLocalReview: false;
      readonly code:
        | "invalid_contract"
        | "invalid_reference"
        | "operation_not_catalogued"
        | "evidence_missing"
        | "invalid_window"
        | "not_yet_valid"
        | "expired";
      readonly reason: string;
    };

/**
 * Validate an Atlas handoff as INPUT TO Diamond's local review.
 *
 * A successful result does not create an AuthorisedTarget and cannot be passed
 * directly to the command broker as permission. Diamond's target register,
 * authorisation evidence, accepted standing, operation list, expiry and rate
 * limits remain the final execution gate.
 */
export function reviewAtlasDiamondHandoff(
  value: AtlasDiamondHandoff,
  now = new Date(),
): AtlasDiamondHandoffReview {
  if (value.contract !== ATLAS_DIAMOND_HANDOFF_CONTRACT) {
    return {
      admissibleForLocalReview: false,
      code: "invalid_contract",
      reason: "Unknown Atlas↔Diamond handoff contract.",
    };
  }

  for (const [field, ref] of [
    ["handoffRef", value.handoffRef],
    ["targetRef", value.targetRef],
    ["authorityRef", value.authorityRef],
    ...value.evidenceRefs.map((ref, index) => [`evidenceRefs[${index}]`, ref] as const),
  ] as const) {
    if (!OPAQUE_FEDERATION_REF.test(ref)) {
      return {
        admissibleForLocalReview: false,
        code: "invalid_reference",
        reason: `${field} must be an opaque federation reference.`,
      };
    }
  }

  if (!findOperation(value.operationId)) {
    return {
      admissibleForLocalReview: false,
      code: "operation_not_catalogued",
      reason: "The handoff names an operation outside Diamond's fixed catalogue.",
    };
  }

  if (value.evidenceRefs.length === 0) {
    return {
      admissibleForLocalReview: false,
      code: "evidence_missing",
      reason: "Atlas handoff material without evidence references is not reviewable authority input.",
    };
  }

  const issued = Date.parse(value.issuedAt);
  const expires = Date.parse(value.expiresAt);
  const at = now.getTime();
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || issued >= expires) {
    return {
      admissibleForLocalReview: false,
      code: "invalid_window",
      reason: "The handoff validity window is invalid.",
    };
  }
  if (at < issued) {
    return {
      admissibleForLocalReview: false,
      code: "not_yet_valid",
      reason: "The handoff validity window has not opened.",
    };
  }
  if (at >= expires) {
    return {
      admissibleForLocalReview: false,
      code: "expired",
      reason: "The handoff validity window has closed.",
    };
  }

  return {
    admissibleForLocalReview: true,
    handoff: Object.freeze({
      ...value,
      evidenceRefs: Object.freeze([...value.evidenceRefs]),
    }),
    note:
      "Handoff is structurally reviewable only. Diamond must independently resolve an accepted local target before any broker admission.",
  };
}
