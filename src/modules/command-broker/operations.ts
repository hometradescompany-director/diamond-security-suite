/**
 * The fixed operation catalogue.
 *
 * There is no free-form command string anywhere in this system. An operation
 * exists here, with a typed parameter schema and a declared blast radius, or it
 * cannot be requested at all. Adding an operation is a deliberate, reviewable
 * act — not a runtime string.
 */

import { z } from "zod";
import {
  MAX_WAYBACK_METADATA_BYTES,
  WAYBACK_IMPORT_OPERATION,
  waybackTimestamp,
} from "../historical-trust/wayback";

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
  {
    id: WAYBACK_IMPORT_OPERATION,
    label: "Import a Wayback historical anchor",
    description:
      "Imports supplied Wayback Availability JSON for an exactly authorised public site root. No network request, archived content, or trust promotion.",
    blastRadius: "read_only_local",
    reachesNetwork: false,
    maxSwordTierRank: 0,
    defaultRateLimitPerHour: 12,
    schema: z.object({
      requestedTimestamp: z.string().refine((value) => waybackTimestamp(value) !== null),
      metadataJson: z.string().min(2).max(MAX_WAYBACK_METADATA_BYTES),
    }).strict(),
  },
] as const;

const BY_ID = new Map(OPERATIONS.map((operation) => [operation.id, operation]));

export function findOperation(id: string): OperationDefinition | undefined {
  return BY_ID.get(id);
}

export function operationIds(): string[] {
  return OPERATIONS.map((operation) => operation.id);
}
