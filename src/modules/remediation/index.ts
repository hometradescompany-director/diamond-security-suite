export type RemediationState =
  | "none"
  | "planned"
  | "in_progress"
  | "ready_for_retest"
  | "blocked"
  | "verified"
  | "reopened";

export interface RemediationFinding {
  id: string;
  targetId: string;
  title: string;
  standing: string;
  severity: string;
  remediation: string;
  remediationState: string;
}

export interface RemediationPlan {
  findingId: string;
  targetId: string;
  state: "planned";
  owner: string;
  targetDate: string | null;
  objective: string;
  steps: string[];
  verificationRequirements: string[];
  caveats: string[];
}

export interface RemediationTransition {
  ok: boolean;
  from: RemediationState;
  to: RemediationState;
  reason: string;
}

const TRANSITIONS: ReadonlyMap<RemediationState, readonly RemediationState[]> = new Map([
  ["none", ["planned"]],
  ["planned", ["in_progress", "blocked"]],
  ["in_progress", ["ready_for_retest", "blocked"]],
  ["blocked", ["planned", "in_progress"]],
  ["ready_for_retest", ["reopened"]],
  ["verified", ["reopened"]],
  ["reopened", ["planned", "in_progress"]],
]);

export function normaliseRemediationState(value: string | null | undefined): RemediationState {
  const known: RemediationState[] = [
    "none",
    "planned",
    "in_progress",
    "ready_for_retest",
    "blocked",
    "verified",
    "reopened",
  ];
  return known.includes(value as RemediationState) ? (value as RemediationState) : "none";
}

export function canTransitionRemediation(
  fromRaw: string,
  to: RemediationState,
  opts: { hasChangeEvidence?: boolean; hasRetestEvidence?: boolean } = {},
): RemediationTransition {
  const from = normaliseRemediationState(fromRaw);
  if (to === "verified") {
    return {
      ok: Boolean(opts.hasRetestEvidence),
      from,
      to,
      reason: opts.hasRetestEvidence
        ? "Verification is backed by recorded retest evidence."
        : "A remediation cannot become verified without recorded retest evidence.",
    };
  }

  const allowed = TRANSITIONS.get(from) ?? [];
  if (!allowed.includes(to)) {
    return { ok: false, from, to, reason: `'${from}' may not become '${to}'.` };
  }

  if (to === "ready_for_retest" && !opts.hasChangeEvidence) {
    return {
      ok: false,
      from,
      to,
      reason: "Ready-for-retest requires a recorded change summary or evidence reference.",
    };
  }

  return { ok: true, from, to, reason: `'${from}' -> '${to}' is a permitted remediation transition.` };
}

export function buildRemediationPlan(
  finding: RemediationFinding,
  input: { owner: string; targetDate?: string | null; notes?: string | null },
): RemediationPlan {
  const objective =
    finding.remediation.trim() ||
    `Resolve the condition recorded by finding '${finding.title}' without widening the authorised test scope.`;

  const steps = [
    "Preserve the current finding, evidence and provenance before changing the system.",
    objective,
    "Record what changed, who changed it, and the deployment or configuration reference.",
    "Move the remediation to ready_for_retest only after change evidence exists.",
    "Retest the same authorised target and the same relevant control surface.",
    "Mark verified only when recorded retest evidence supports the fix; otherwise reopen the finding.",
  ];

  const verificationRequirements = [
    "same authorised target identity",
    "same or stricter scope boundary",
    "recorded retest evidence",
    "no unresolved regression in the retested control set",
    "preserved baseline and remediation evidence",
  ];

  const caveats = [
    "This plan does not execute the remediation.",
    "Planning does not prove the finding is fixed.",
    "A provider advisory or operator claim cannot substitute for retest evidence.",
  ];

  if (input.notes?.trim()) {
    steps.splice(2, 0, `Operator note: ${input.notes.trim()}`);
  }

  return {
    findingId: finding.id,
    targetId: finding.targetId,
    state: "planned",
    owner: input.owner.trim(),
    targetDate: input.targetDate?.trim() || null,
    objective,
    steps,
    verificationRequirements,
    caveats,
  };
}
