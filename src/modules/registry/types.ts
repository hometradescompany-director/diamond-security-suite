/**
 * Non-executing registry contracts for Diamond's external knowledge boundary.
 * These records describe sources, authorities, capabilities and provenance.
 * They do not grant execution authority and never replace the target register.
 */
export type RegistryStanding = "candidate" | "accepted" | "suspended" | "revoked" | "expired";
export type SourceKind = "government" | "local_authority" | "professional_registry" | "public_api" | "commercial" | "community" | "unknown";
export type AuthorityLevel = "canonical" | "authoritative" | "official" | "supplementary" | "unverified";

export interface SourceRecord {
  id: string;
  name: string;
  publisher: string;
  kind: SourceKind;
  authority: AuthorityLevel;
  jurisdiction?: string;
  canonicalUrl: string;
  endpoint?: string;
  protocol?: "rest" | "graphql" | "arcgis-rest" | "geojson" | "wms" | "wfs" | "feed" | "web";
  licence?: string;
  termsUrl?: string;
  declaredCapabilities: readonly string[];
  standing: RegistryStanding;
  observedAt?: string;
  expiresAt?: string;
}

export interface AuthorityRecord {
  id: string;
  name: string;
  authorityType: "government" | "regulator" | "professional_body" | "service_owner" | "publisher";
  jurisdiction?: string;
  sourceIds: readonly string[];
  standing: RegistryStanding;
}

export interface CapabilityRecord {
  id: string;
  label: string;
  description: string;
  risk: "read_only" | "advisory" | "consequential";
  requiresHumanApproval: boolean;
  sourceIds: readonly string[];
}

export interface EvidenceRef {
  sourceId: string;
  observedAt: string;
  contentHash?: string;
  licenceStanding?: string;
  locator?: string;
}

export interface ClaimRecord {
  id: string;
  subjectRef: string;
  predicate: string;
  objectRef: string;
  evidence: readonly EvidenceRef[];
  authorityRef?: string;
  validFrom?: string;
  validTo?: string;
  confidence: number;
}

export function sourceCanSupport(source: SourceRecord, requiredAuthority: AuthorityLevel): boolean {
  const rank: Record<AuthorityLevel, number> = { unverified: 0, supplementary: 1, official: 2, authoritative: 3, canonical: 4 };
  return source.standing === "accepted" && rank[source.authority] >= rank[requiredAuthority];
}

export function claimIsTimeValid(claim: ClaimRecord, at: string): boolean {
  const t = Date.parse(at);
  return Number.isFinite(t)
    && (!claim.validFrom || t >= Date.parse(claim.validFrom))
    && (!claim.validTo || t <= Date.parse(claim.validTo));
}
