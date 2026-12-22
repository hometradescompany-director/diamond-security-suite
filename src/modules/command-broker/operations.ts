/**
 * The fixed operation catalogue.
 *
 * There is no free-form command string anywhere in this system. An operation
 * exists here, with a typed parameter schema and a declared blast radius, or it
 * cannot be requested at all. Adding an operation is a deliberate, reviewable
 * act — not a runtime string.
 */

import { z } from "zod";

export type BlastRadius = "read_only_local" | "read_only_remote" | "synthetic_local" | "none";

export interface OperationDefinition {
  id: string;
  label: string;
  description: string;
  blastRadius: BlastRadius;
  /** Whether the operation reaches outside this process at all. */
  reachesNetwork: boolean;
  /** Highest sword tier this operation can produce. */
  maxSwordTierRank: number;
  schema: z.ZodTypeAny;
  /** Hard ceiling on how many times per hour this may run against one target. */
  defaultRateLimitPerHour: number;
}

export const OPERATIONS: readonly OperationDefinition[] = [
  {
    id: "inventory.dependencies",
    label: "Inventory declared dependencies",
    description:
      "Reads a declared dependency manifest supplied by the operator and records package/version observations. Reads nothing else.",
    blastRadius: "read_only_local",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 12,
    schema: z.object({
      manifestPath: z.string().min(1).max(300),
      manifestContent: z.string().min(1).max(400_000),
      ecosystem: z.enum(["npm", "pypi", "cargo", "go", "maven", "nuget", "rubygems"]),
    }),
  },
  {
    id: "advisory.lookup",
    label: "Look up public advisories",
    description:
      "Queries a public advisory source for known vulnerabilities affecting an observed package version. Read-only, no authentication, no payload.",
    blastRadius: "read_only_remote",
    reachesNetwork: true,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 240,
    schema: z.object({
      ecosystem: z.enum(["npm", "pypi", "cargo", "go", "maven", "nuget", "rubygems"]),
      packageName: z.string().min(1).max(200),
      packageVersion: z.string().min(1).max(80),
    }),
  },
  {
    id: "sbom.inventory",
    label: "Inventory an SBOM",
    description:
      "Parses an operator-supplied CycloneDX or SPDX JSON document, normalises components, and records dependency observations. No network access.",
    blastRadius: "read_only_local",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 24,
    schema: z.object({
      format: z.enum(["auto", "cyclonedx", "spdx"]).default("auto"),
      documentName: z.string().min(1).max(300),
      content: z.string().min(2).max(2_000_000),
    }),
  },
  {
    id: "sbom.compare",
    label: "Compare two SBOM snapshots",
    description:
      "Parses two operator-supplied SBOM snapshots and reports added, removed, and version-changed components. No network access.",
    blastRadius: "read_only_local",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 24,
    schema: z.object({
      format: z.enum(["auto", "cyclonedx", "spdx"]).default("auto"),
      baselineName: z.string().min(1).max(300),
      baselineContent: z.string().min(2).max(2_000_000),
      currentName: z.string().min(1).max(300),
      currentContent: z.string().min(2).max(2_000_000),
    }),
  },
  {
    id: "intelligence.enrich_cve",
    label: "Enrich a CVE with public security intelligence",
    description:
      "Correlates one CVE across fixed read-only public intelligence providers. It sends no request to the authorised target and cannot widen target scope.",
    blastRadius: "read_only_remote",
    reachesNetwork: true,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 60,
    schema: z.object({
      cve: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^CVE-\d{4}-\d{4,}$/i, "Expected a CVE identifier such as CVE-2024-12345"),
    }),
  },
  {
    id: "signature.scan_text",
    label: "Scan supplied text against inert signatures",
    description:
      "Matches operator-supplied text against a small set of inert, non-executing indicators such as the EICAR test string. Nothing is executed.",
    blastRadius: "read_only_local",
    reachesNetwork: false,
    maxSwordTierRank: 1,
    defaultRateLimitPerHour: 120,
    schema: z.object({
      subject: z.string().min(1).max(200),
      content: z.string().min(1).max(200_000),
    }),
  },
  {
    id: "remediation.plan",
    label: "Plan remediation for a finding",
    description:
      "Builds and records a bounded remediation plan for an existing finding on the authorised target. Planning does not execute changes.",
    blastRadius: "none",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 120,
    schema: z.object({
      findingId: z.string().uuid(),
      owner: z.string().min(2).max(200),
      targetDate: z.string().max(40).optional().default(""),
      notes: z.string().max(2000).optional().default(""),
    }),
  },
  {
    id: "remediation.mark_ready_for_retest",
    label: "Mark remediation ready for retest",
    description:
      "Records change evidence and moves an existing remediation to ready-for-retest. It does not mark the finding fixed or verified.",
    blastRadius: "none",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 120,
    schema: z.object({
      findingId: z.string().uuid(),
      changeSummary: z.string().min(12).max(4000),
      evidenceReference: z.string().min(3).max(1000),
    }),
  },
  {
    id: "posture.record_observation",
    label: "Record a posture observation",
    description:
      "Records a human-supplied configuration observation as a finding with declared confidence. Diamond does not infer it.",
    blastRadius: "none",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 200,
    schema: z.object({
      title: z.string().min(3).max(200),
      observation: z.string().min(3).max(4000),
      severity: z.enum(["info", "low", "medium", "high", "critical"]),
      confidence: z.number().min(0).max(1),
      remediation: z.string().max(4000).default(""),
    }),
  },
] as const;

const BY_ID = new Map(OPERATIONS.map((operation) => [operation.id, operation]));

export function findOperation(id: string): OperationDefinition | undefined {
  return BY_ID.get(id);
}

export function operationIds(): string[] {
  return OPERATIONS.map((operation) => operation.id);
}
