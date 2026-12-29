// Diamond Shieldwall v1 — competency descriptors, not permission roles.
// The existing role matrix, authorised target register, guardian and broker
// remain the sole execution/authority boundary. Nothing here invokes them.
export const SHIELDWALL_SCHEMA = "diamond.shieldwall/v1" as const;

export const SHIELD_RANKS = [
  { id: "watcher", title: "Watcher", competency: "observe-and-record", evidence: "Distinguish an observation, an uncertainty, and a refusal; preserve their provenance." },
  { id: "soldier", title: "Shieldkeeper / Soldier", competency: "verify-defensive-control", evidence: "Demonstrate a protective control with a benign fixture and recorded result." },
  { id: "sergeant", title: "Sergeant", competency: "coordinate-bounded-review", evidence: "Review a bounded work handoff and identify stale, refused or missing evidence." },
  { id: "captain", title: "Captain", competency: "plan-remediation", evidence: "Propose a reversible remediation with success criteria, rollback plan and independent retest." },
  { id: "supervisor", title: "Supervisor", competency: "audit-safeguards", evidence: "Independently audit scope, approvals, evidence, stop conditions and unresolved gaps." },
  { id: "general", title: "General", competency: "steward-constitutional-boundary", evidence: "Review cross-formation risks, resource ceilings, succession, and the constitutional boundary." },
] as const;
export type ShieldRankId = (typeof SHIELD_RANKS)[number]["id"];

// These are learning and review domains, not executable capabilities.
// Listed operation IDs are references to the existing closed catalogue only.
export const SHIELD_FORMATIONS = [
  { id: "identity-access", title: "Identity & Access", remit: "Account lifecycle, least privilege, scoped authorization and revocation.", proof: "Evidence review of a bounded access policy and its refusal paths.", catalogueRefs: ["posture.record_observation"] },
  { id: "command-boundary", title: "Command & Interface", remit: "Typed CLI and application inputs, fixed broker, no arbitrary execution.", proof: "Benign malformed-input rejection and refusal evidence; no executable payloads.", catalogueRefs: ["signature.scan_text", "posture.record_observation"] },
  { id: "data-protection", title: "Data & Privacy", remit: "Database constraints, row visibility, data minimization and secret handling.", proof: "A synthetic access-boundary regression and data minimization review.", catalogueRefs: ["posture.record_observation"] },
  { id: "application-protection", title: "Application & Service", remit: "Application configuration, validation, session boundaries and safe hardening.", proof: "Review a supplied configuration with a defensive control regression.", catalogueRefs: ["signature.scan_text", "posture.record_observation"] },
  { id: "supply-chain", title: "Software Supply Chain", remit: "Declared dependencies, provenance, public advisories and upgrade review.", proof: "A bounded inventory, dated advisory observation, or typed advisory absence.", catalogueRefs: ["inventory.dependencies", "advisory.lookup", "posture.record_observation"] },
  { id: "evidence-witness", title: "Evidence & Integrity", remit: "Append-only receipts, traceability, confidence and independent verification.", proof: "Reconcile a receipt to its source and distinguish missing, stale and verified evidence.", catalogueRefs: ["posture.record_observation"] },
  { id: "resilience-response", title: "Resilience & Recovery", remit: "Incident triage, safe halt, containment review, backup and recovery exercises.", proof: "A tabletop recovery or stop exercise with a recorded outcome and review.", catalogueRefs: ["posture.record_observation"] },
  { id: "governance-learning", title: "Governance & Learning", remit: "Review separation of duties, policy, training and reversible stewardship.", proof: "An independent review of scope, authorization, competence and succession.", catalogueRefs: ["posture.record_observation"] },
] as const;
export type ShieldFormationId = (typeof SHIELD_FORMATIONS)[number]["id"];
type CatalogueRef = (typeof SHIELD_FORMATIONS)[number]["catalogueRefs"][number];

export interface ShieldSeat {
  readonly id: string;
  readonly formation: ShieldFormationId;
  readonly rank: ShieldRankId;
  readonly title: string;
  readonly requiredCompetencies: readonly string[];
  readonly domainEvidence: string;
  readonly catalogueRefs: readonly CatalogueRef[];
  readonly standing: "vacant-template";
  readonly subjectRef: null;
  readonly grantsAuthority: false;
}

export function projectShieldRoster(): readonly ShieldSeat[] {
  return SHIELD_FORMATIONS.flatMap(formation =>
    SHIELD_RANKS.map((rank, index) => ({
      id: `diamond.shieldwall.${formation.id}.${rank.id}`,
      formation: formation.id,
      rank: rank.id,
      title: `${formation.title} — ${rank.title}`,
      requiredCompetencies: SHIELD_RANKS.slice(0, index + 1).map(r => r.competency),
      domainEvidence: formation.proof,
      catalogueRefs: [...formation.catalogueRefs],
      standing: "vacant-template" as const,
      subjectRef: null,
      grantsAuthority: false as const,
    })),
  );
}

/** Submitted evidence pointers are untrusted and not validated by this module.
 * A structurally reviewable nomination is never approval, assignment or permission.
 */
export interface ShieldCompetencyEvidence {
  readonly competency: string;
  readonly formation: ShieldFormationId;
  readonly subjectRef: string;
  readonly reviewerRef: string;
  readonly evidenceRef: string;
  readonly sha256: string;
}
export interface ShieldNomination {
  readonly subjectRef: string;
  readonly formation: ShieldFormationId;
  readonly rank: ShieldRankId;
  readonly evidence: readonly ShieldCompetencyEvidence[];
}
export type ShieldNominationReview =
  | { readonly standing: "ineligible_for_review"; readonly reasons: readonly string[]; readonly grantsAuthority: false }
  | { readonly standing: "structurally_reviewable"; readonly requiredIndependentVerification: true; readonly grantsAuthority: false };

const validRef = (ref: unknown): ref is string =>
  typeof ref === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:/#-]{0,159}$/.test(ref);
const validDigest = (digest: unknown): digest is string =>
  typeof digest === "string" && /^[0-9a-f]{64}$/.test(digest);

export function reviewShieldNomination(input: unknown): ShieldNominationReview {
  const reasons: string[] = [];
  const refuse = (): ShieldNominationReview => ({ standing: "ineligible_for_review", reasons, grantsAuthority: false });
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    reasons.push("malformed_nomination"); return refuse();
  }
  const n = input as Partial<ShieldNomination>;
  const seat = projectShieldRoster().find(s => s.formation === n.formation && s.rank === n.rank);
  if (!seat || !validRef(n.subjectRef) || !Array.isArray(n.evidence) || n.evidence.length > 6) {
    reasons.push("unknown_or_malformed_nomination"); return refuse();
  }
  const seenCompetencies = new Set<string>();
  const seenEvidence = new Set<string>();
  for (const item of n.evidence) {
    if (!item || typeof item !== "object" || item.formation !== seat.formation ||
        item.subjectRef !== n.subjectRef || !validRef(item.reviewerRef) || !validRef(item.evidenceRef) ||
        !validDigest(item.sha256) || !seat.requiredCompetencies.includes(item.competency)) {
      reasons.push("malformed_or_wrong_scope_evidence"); continue;
    }
    if (item.reviewerRef.toLowerCase() === n.subjectRef.toLowerCase()) {
      reasons.push("self_review_refused"); continue;
    }
    if (seenCompetencies.has(item.competency) || seenEvidence.has(item.evidenceRef) || seenEvidence.has(item.sha256)) {
      reasons.push("duplicate_evidence"); continue;
    }
    seenCompetencies.add(item.competency);
    seenEvidence.add(item.evidenceRef);
    seenEvidence.add(item.sha256);
  }
  for (const competency of seat.requiredCompetencies) {
    if (!seenCompetencies.has(competency)) reasons.push(`missing:${competency}`);
  }
  return reasons.length ? refuse() : { standing: "structurally_reviewable", requiredIndependentVerification: true, grantsAuthority: false };
}
