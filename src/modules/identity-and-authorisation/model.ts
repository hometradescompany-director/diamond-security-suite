/**
 * Authorised target model — the fail-closed gate every operation passes through.
 *
 * Nothing in this file talks to the network or the database. It answers one
 * question: given a target record and a moment in time, may this system touch
 * that target at all, and for which operation?
 *
 * The default answer is no. Every path that returns `reachable: true` must do
 * so by explicit construction, never by falling off the end of a branch.
 */

export type TargetStatus =
  | "unknown"
  | "claimed"
  | "pending"
  | "accepted"
  | "expired"
  | "revoked"
  | "contradictory"
  | "provenance_lost";

export type TargetKind =
  | "repository"
  | "package"
  | "service"
  | "hostname"
  | "local_environment"
  | "network_range"
  | "account";

export type TargetEnvironment =
  | "local"
  | "synthetic"
  | "development"
  | "staging"
  | "production"
  | "unknown";

export interface AuthorisedTarget {
  id: string;
  label: string;
  kind: TargetKind;
  exactIdentifier: string;
  responsibleParty: string;
  authorisationEvidence: string;
  permittedOperations: readonly string[];
  prohibitedOperations: readonly string[];
  startsAt: string;
  expiresAt: string;
  rateLimitPerHour: number;
  environment: TargetEnvironment;
  status: TargetStatus;
  provenance: string;
  claimedBy: string;
  approvedBy: string | null;
}

export type RefusalCode =
  | "target_not_registered"
  | "target_not_accepted"
  | "target_expired"
  | "target_revoked"
  | "target_contradictory"
  | "target_provenance_lost"
  | "authorisation_not_yet_started"
  | "operation_not_permitted"
  | "operation_explicitly_prohibited"
  | "rate_limit_exceeded"
  | "self_approval_refused"
  | "approver_role_missing"
  | "approval_evidence_missing"
  | "acceptance_already_expired";

export interface Reachable {
  reachable: true;
  target: AuthorisedTarget;
}

export interface Unreachable {
  reachable: false;
  code: RefusalCode;
  reason: string;
}

export type Reachability = Reachable | Unreachable;

const NON_ACCEPTED_REASON: Record<Exclude<TargetStatus, "accepted">, { code: RefusalCode; reason: string }> = {
  unknown: {
    code: "target_not_accepted",
    reason: "This target's standing is unknown. Unknown is not permission.",
  },
  claimed: {
    code: "target_not_accepted",
    reason: "This target has been claimed but not approved. A claim is not an authorisation.",
  },
  pending: {
    code: "target_not_accepted",
    reason: "This target is awaiting a separate approver's decision.",
  },
  expired: {
    code: "target_expired",
    reason: "This authorisation has expired. Expiry closes the window; it does not extend it.",
  },
  revoked: {
    code: "target_revoked",
    reason: "This authorisation was revoked. Revocation is final for this record.",
  },
  contradictory: {
    code: "target_contradictory",
    reason:
      "This target carries contradictory authorisation records. A contradiction is held open, not silently resolved in favour of access.",
  },
  provenance_lost: {
    code: "target_provenance_lost",
    reason: "The provenance of this authorisation cannot be established, so it cannot be relied upon.",
  },
};

/**
 * Can this operation touch this target right now?
 * Every refusal is typed. There is no generic "denied".
 */
export function evaluateReachability(
  target: AuthorisedTarget | null | undefined,
  operationId: string,
  now: Date,
): Reachability {
  if (!target) {
    return {
      reachable: false,
      code: "target_not_registered",
      reason: "This target is not in the authorised register. Absence from the register is a refusal, not a gap.",
    };
  }

  if (target.status !== "accepted") {
    const { code, reason } = NON_ACCEPTED_REASON[target.status];
    return { reachable: false, code, reason };
  }

  const startsAt = Date.parse(target.startsAt);
  const expiresAt = Date.parse(target.expiresAt);
  const at = now.getTime();

  if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt)) {
    return {
      reachable: false,
      code: "target_contradictory",
      reason: "The authorisation window cannot be read, so the window is treated as closed.",
    };
  }
  if (at < startsAt) {
    return {
      reachable: false,
      code: "authorisation_not_yet_started",
      reason: "This authorisation window has not opened yet.",
    };
  }
  if (at >= expiresAt) {
    return {
      reachable: false,
      code: "target_expired",
      reason: "This authorisation window has closed.",
    };
  }

  if (target.prohibitedOperations.includes(operationId)) {
    return {
      reachable: false,
      code: "operation_explicitly_prohibited",
      reason: `The operation '${operationId}' is explicitly prohibited for this target.`,
    };
  }
  if (!target.permittedOperations.includes(operationId)) {
    return {
      reachable: false,
      code: "operation_not_permitted",
      reason: `The operation '${operationId}' is not in this target's permitted set. Only listed operations are allowed.`,
    };
  }

  return { reachable: true, target };
}

export interface ApprovalRequest {
  claimedBy: string;
  approverUserId: string;
  approverIsApprover: boolean;
  approvalEvidence: string;
  expiresAt: string;
  singleOwnerBootstrap: boolean;
  now: Date;
}

export type ApprovalDecision =
  | { accepted: true; bootstrapUsed: boolean; note: string }
  | { accepted: false; code: RefusalCode; reason: string };

/**
 * A claimant may not approve their own target. The single exception is an
 * explicitly recorded single-owner bootstrap policy, and when it is used the
 * decision says so on the record rather than pretending a second party existed.
 */
export function evaluateApproval(request: ApprovalRequest): ApprovalDecision {
  if (!request.approverIsApprover) {
    return {
      accepted: false,
      code: "approver_role_missing",
      reason: "Approval requires a recorded approver role. Being signed in is not being an approver.",
    };
  }
  if (request.approvalEvidence.trim().length < 12) {
    return {
      accepted: false,
      code: "approval_evidence_missing",
      reason:
        "Approval must record what the approver relied on — who authorised the work, and where that authorisation lives.",
    };
  }
  const expiresAt = Date.parse(request.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= request.now.getTime()) {
    return {
      accepted: false,
      code: "acceptance_already_expired",
      reason: "An authorisation cannot be accepted into an already-closed window.",
    };
  }
  if (request.approverUserId === request.claimedBy) {
    if (!request.singleOwnerBootstrap) {
      return {
        accepted: false,
        code: "self_approval_refused",
        reason:
          "The claimant may not approve their own target. Record a single-owner bootstrap policy first, or have a second approver decide.",
      };
    }
    return {
      accepted: true,
      bootstrapUsed: true,
      note: "Accepted under the recorded single-owner bootstrap policy. Separation of claimant and approver was not achieved and is recorded as such.",
    };
  }
  return {
    accepted: true,
    bootstrapUsed: false,
    note: "Accepted by an approver distinct from the claimant.",
  };
}

/** A target whose window has closed is expired regardless of its stored status. */
export function effectiveStatus(target: AuthorisedTarget, now: Date): TargetStatus {
  if (target.status !== "accepted") return target.status;
  const expiresAt = Date.parse(target.expiresAt);
  if (!Number.isFinite(expiresAt)) return "contradictory";
  return expiresAt <= now.getTime() ? "expired" : "accepted";
}
