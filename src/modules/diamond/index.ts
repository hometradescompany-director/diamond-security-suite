// Diamond — security specialisation of the Threshold Guardian.
// Public surface. See DOCTRINE.md.

export * from "./types";
export { evaluateDiamondAction, TIER_APPROVAL } from "./lib/guardian";
export { PROBES, PROBE_BY_ID, PASSIVE_BASELINE, totalRequestCost } from "./lib/probes";
export {
  canTransition,
  clampConfidence,
  reportedSeverity,
  severityRank,
  STANDING_TRANSITIONS,
  CONFIDENCE_CEILING,
} from "./lib/findings";
export {
  abortRun,
  checkEnvelope,
  clampEnvelope,
  newEnvelopeState,
  noteRequestFinished,
  noteRequestStarted,
} from "./lib/envelope";
export { hostMatches, scopeIsOverBroad, urlInScope } from "./lib/scope";
export { executeRun, interpret, defaultFetcher } from "./lib/executor";
export type { ExecutedRun, Fetcher, HttpProbeResponse, RunPlan } from "./lib/executor";
// ADAPTATION (import from Atlas commit 5a1c032e815b9a461cea79d0148fc37d863e2ad0):
// the Atlas-bound server surface `./lib/diamond.functions` was NOT transferred.
// It depended on Atlas tables and the Atlas stewardship emitter. This repository
// exposes its own bounded server surface through the command broker instead.
// The omission is recorded in docs/provenance/import-record.md.
export {
  approvalRequirement,
  approvalStanding,
  activeApproval,
  checkApprovalGrant,
  grantableTiers,
  toTierApproval,
} from "./lib/approvals";
export type { ApprovalRow } from "./lib/approvals";
export { buildDiamondReportHtml, reportFilename } from "./lib/report";
export type { PrePublicationReport, ReportRunDetail } from "./lib/report";
export {
  assessDeploymentSurface,
  buildSelfTarget,
  ATLAS_SELF_TARGET_LABEL,
} from "./lib/self-assessment";
export type { PrePublicationVerdict } from "./lib/self-assessment";
export {
  DIAMOND_ACTION_MATRIX,
  DIAMOND_ACTION_BY_KEY,
  DIAMOND_STAFF_ROLES,
  permitsDiamondAction,
  permitsTierApproval,
  projectMatrixForRoles,
  tierApprovalRoles,
} from "./lib/roles";
export type { DiamondAction, DiamondRole, ActionPolicy, RoleDecision } from "./lib/roles";
export { DIAMOND_NOTIFICATION_EVENTS, NOTIFICATION_EVENT_KEYS, validateChannelInput } from "./lib/notifications";
export type { DiamondNotificationEvent, ChannelKind } from "./lib/notifications";
export { diffRuns } from "./lib/run-diff";
export type { RunDiff, ProbeDiff, FindingDiff, ProbeChange, DiffRunSide } from "./lib/run-diff";
export type { RunObservers } from "./lib/executor";
export {
  DIAMOND_CLAIM_ID,
  DIAMOND_RECEIPT_ID,
  DIAMOND_RECEIPT_AT,
  DIAMOND_RECEIPT_LABEL,
  buildDiamondImplementationReceipt,
  diamondReceiptProgress,
} from "./lib/implementation-receipt";
export type {
  DiamondImplementationReceipt,
  DiamondCapabilityRow,
  DiamondProgress,
} from "./lib/implementation-receipt";

export {
  PROHIBITED_TARGETING_BASES,
  FORBIDDEN_ACCOUNTABILITY_ACTIONS,
  compileAccountabilityCase,
  assessAccountabilityEvidence,
  assessReferralReadiness,
  accountabilityActionIsForbidden,
} from "./lib/accountability";
export type {
  AccountabilityTargetingBasis,
  AccountabilityEvidenceKind,
  AccountabilityEvidenceOrigin,
  EvidenceDirectness,
  EvidenceRelation,
  AccountabilityEvidenceRef,
  AccountabilityAbsenceKind,
  AccountabilityAbsence,
  InvestigationEvidenceStanding,
  ExternalAssertionStanding,
  AccountabilityEpistemicAssessment,
  AccountabilityCaseInput,
  AccountabilityCaseStanding,
  AccountabilityReviewIssue,
  AccountabilityCasePacket,
  AccountabilityNextAction,
  ForbiddenAccountabilityAction,
  HumanAccountabilityReview,
} from "./lib/accountability";
