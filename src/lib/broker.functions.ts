/**
 * The only entry point through which an operation reaches anything.
 *
 * Containment, stated honestly: refusal happens in this process, before any
 * work begins. No shell, subprocess, or untrusted executable code is involved
 * anywhere in this path. Network-level egress isolation is NOT provided here
 * and is recorded as a typed absence in the provenance register.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { admit, boundOutput } from "@/modules/command-broker/broker";
import { rowToTarget } from "./authority.functions";
import { type Json } from "@/integrations/supabase/types";
import {
  createHistoricalWitness,
  WAYBACK_IMPORT_OPERATION,
  type HistoricalWitnessEnvelope,
} from "@/modules/historical-trust/wayback";

const invokeSchema = z.object({
  targetId: z.string().uuid(),
  operationId: z.string().min(1).max(80),
  parameters: z.record(z.string(), z.unknown()),
});

/** Inert indicators only. Nothing here is executable and nothing is executed. */
const INERT_SIGNATURES: { key: string; label: string; needle: string; severity: string }[] = [
  {
    key: "eicar",
    label: "EICAR anti-malware test string",
    needle: "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
    severity: "medium",
  },
  { key: "eval_base64", label: "Base64-decoded eval pattern", needle: "eval(atob(", severity: "high" },
  { key: "curl_pipe_shell", label: "Remote script piped into a shell", needle: "curl -s", severity: "medium" },
  { key: "child_process", label: "Dynamic subprocess construction", needle: "child_process", severity: "low" },
];

interface OsvVulnerability {
  id: string;
  summary?: string;
  details?: string;
  severity?: { type: string; score: string }[];
  references?: { url: string }[];
  affected?: { ranges?: { events?: { fixed?: string }[] }[] }[];
}

export const invokeOperation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => invokeSchema.parse(data))
  .handler(async ({ data, context }) => {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();

    const [targetQuery, countQuery] = await Promise.all([
      context.supabase.from("authorised_targets").select("*").eq("id", data.targetId).maybeSingle(),
      context.supabase
        .from("broker_invocations")
        .select("id", { count: "exact", head: true })
        .eq("target_id", data.targetId)
        .gte("invoked_at", hourAgo),
    ]);

    const row = targetQuery.data;
    const count = countQuery.count;
    // The new historical import must not assume that a failed authority/count
    // lookup means an empty invocation history.
    if (
      data.operationId === WAYBACK_IMPORT_OPERATION &&
      (targetQuery.error || countQuery.error || count === null)
    ) {
      return {
        ok: false as const,
        code: "authority_read_unconfirmed",
        reason: "Historical import withheld: authority or invocation count could not be verified.",
      };
    }
    const target = row ? rowToTarget(row as never) : null;

    const decision = admit({
      operationId: data.operationId,
      parameters: data.parameters,
      target,
      invocationsInLastHour: count ?? 0,
      emergencyStopEngaged: false,
      now,
    });

    if (!decision.admitted) {
      await context.supabase.from("broker_invocations").insert({
        operation_id: data.operationId,
        target_id: target?.id ?? null,
        actor_user_id: context.userId,
        parameters: {},
        outcome: "refused",
        refusal_reason: decision.code,
      });
      await context.supabase.from("audit_events").insert({
        event_kind: "broker.refused",
        actor_user_id: context.userId,
        subject: `${data.operationId}@${data.operationId === WAYBACK_IMPORT_OPERATION ? (target?.id ?? "unregistered") : (target?.exactIdentifier ?? "unregistered")}`,
        decision: decision.code,
        detail: { reason: decision.reason },
      });
      return { ok: false as const, code: decision.code, reason: decision.reason };
    }

    const started = Date.now();
    let summary = "";
    let recordedFindings = 0;
    const notes: string[] = [];
    let historical: HistoricalWitnessEnvelope | null = null;

    try {
      if (decision.operation.id === "inventory.dependencies") {
        const params = decision.parameters as { manifestPath: string; manifestContent: string; ecosystem: string };
        const parsedDeps = parseManifest(params.manifestContent);
        if (parsedDeps.length === 0) {
          notes.push("No dependency entries could be read from the supplied manifest. Nothing was inferred.");
        } else {
          await context.supabase.from("dependency_observations").insert(
            parsedDeps.map((dep) => ({
              target_id: decision.target.id,
              ecosystem: params.ecosystem,
              package_name: dep.name,
              package_version: dep.version,
              manifest_path: params.manifestPath,
            })),
          );
        }
        summary = `Recorded ${parsedDeps.length} declared dependencies from ${params.manifestPath}.`;
      } else if (decision.operation.id === "advisory.lookup") {
        const params = decision.parameters as { ecosystem: string; packageName: string; packageVersion: string };
        const result = await lookupAdvisories(params);
        const { data: retrieval } = await context.supabase
          .from("advisory_retrievals")
          .insert({
            source: "OSV.dev",
            request_url: "https://api.osv.dev/v1/query",
            ecosystem: params.ecosystem,
            package_name: params.packageName,
            package_version: params.packageVersion,
            outcome: result.ok ? "retrieved" : "unavailable",
            unavailability_kind: result.ok ? null : result.unavailabilityKind,
          })
          .select("id")
          .single();

        if (!result.ok) {
          await context.supabase.from("typed_absences").insert({
            subject: `advisory:${params.ecosystem}/${params.packageName}@${params.packageVersion}`,
            absence_kind: result.unavailabilityKind,
            note: result.reason,
          });
          summary = `Advisory source unavailable. Recorded as '${result.unavailabilityKind}' rather than as "no vulnerabilities".`;
          notes.push(result.reason);
        } else {
          for (const vuln of result.vulnerabilities) {
            await context.supabase.from("vulnerability_observations").insert({
              retrieval_id: retrieval?.id ?? null,
              advisory_id: vuln.id,
              summary: vuln.summary ?? vuln.details?.slice(0, 300) ?? vuln.id,
              severity: vuln.severity?.[0]?.score ?? "unknown",
              ecosystem: params.ecosystem,
              package_name: params.packageName,
              affected_version: params.packageVersion,
              fixed_version: firstFixedVersion(vuln) ?? null,
              references_json: (vuln.references ?? []).slice(0, 8),
            });
            const { data: finding } = await context.supabase
              .from("security_findings")
              .insert({
                target_id: decision.target.id,
                title: `${vuln.id}: ${params.packageName}@${params.packageVersion}`,
                standing: "corroborated",
                severity: normaliseSeverity(vuln.severity?.[0]?.score),
                confidence: 0.7,
                observation: vuln.summary ?? vuln.details?.slice(0, 1000) ?? "Advisory recorded without a summary.",
                remediation: firstFixedVersion(vuln)
                  ? `Upgrade to ${firstFixedVersion(vuln)} or later.`
                  : "No fixed version is published in the advisory. Remediation is not yet known.",
                provenance: `OSV.dev advisory ${vuln.id}, retrieved ${new Date().toISOString()}`,
                created_by: context.userId,
              })
              .select("id")
              .single();
            if (finding) {
              recordedFindings += 1;
              await context.supabase.from("evidence_records").insert({
                finding_id: finding.id,
                evidence_kind: "public_advisory",
                source: "OSV.dev",
                detail: { advisoryId: vuln.id, references: (vuln.references ?? []).slice(0, 5) },
              });
            }
          }
          summary =
            result.vulnerabilities.length === 0
              ? "The advisory source answered with no matching advisories for this exact version. That is an answer, not a guarantee."
              : `Recorded ${result.vulnerabilities.length} advisories and ${recordedFindings} findings.`;
        }
      } else if (decision.operation.id === "signature.scan_text") {
        const params = decision.parameters as { subject: string; content: string };
        const hits = INERT_SIGNATURES.filter((sig) => params.content.includes(sig.needle));
        for (const hit of hits) {
          const { data: finding } = await context.supabase
            .from("security_findings")
            .insert({
              target_id: decision.target.id,
              title: `Inert indicator matched: ${hit.label}`,
              standing: "observation",
              severity: hit.severity,
              confidence: 0.5,
              observation: `The supplied text for '${params.subject}' contains the '${hit.key}' indicator. Nothing was executed; this is a literal string match.`,
              remediation: "Review the source of this text before trusting it.",
              provenance: "signature.scan_text, inert indicator set",
              created_by: context.userId,
            })
            .select("id")
            .single();
          if (finding) recordedFindings += 1;
        }
        summary =
          hits.length === 0
            ? "No inert indicator matched. This checks a short literal list only and is not a malware verdict."
            : `Matched ${hits.length} inert indicator(s).`;
        notes.push("This operation performs literal string matching. It does not execute, unpack, or emulate anything.");
      } else if (decision.operation.id === WAYBACK_IMPORT_OPERATION) {
        const params = decision.parameters as { requestedTimestamp: string; metadataJson: string };
        historical = await createHistoricalWitness({
          targetRef: decision.target.id,
          targetKind: decision.target.kind,
          targetIdentifier: decision.target.exactIdentifier,
          recordedBy: context.userId,
          observedAt: now,
          requestedTimestamp: params.requestedTimestamp,
          metadataJson: params.metadataJson,
        });
        const result = historical.witness.result;
        summary = result.present
          ? `Imported declared archive metadata: capture ${result.value.capturedAt}, ${result.value.relativeToRequested} the requested time.`
          : "Imported a typed archive absence. No conclusion about historical existence is justified.";
        notes.push(
          "Operator-supplied metadata; no independent archive retrieval or page-content verification.",
          "This import grants no authority and does not alter trust or finding standing.",
        );
      } else if (decision.operation.id === "posture.record_observation") {
        const params = decision.parameters as {
          title: string;
          observation: string;
          severity: string;
          confidence: number;
          remediation: string;
        };
        const { data: finding } = await context.supabase
          .from("security_findings")
          .insert({
            target_id: decision.target.id,
            title: params.title,
            standing: "declared",
            severity: params.severity,
            confidence: params.confidence,
            observation: params.observation,
            remediation: params.remediation,
            provenance: `human-declared by ${context.userId}`,
            created_by: context.userId,
          })
          .select("id")
          .single();
        if (finding) recordedFindings += 1;
        summary = "Recorded a human-declared observation. Diamond did not verify it.";
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown failure";
      await context.supabase.from("broker_invocations").insert({
        operation_id: decision.operation.id,
        target_id: decision.target.id,
        actor_user_id: context.userId,
        parameters: {},
        outcome: "failed",
        refusal_reason: reason,
        duration_ms: Date.now() - started,
      });
      return { ok: false as const, code: "operation_failed", reason };
    }

    const bounded = boundOutput(summary);
    if (historical) {
      // Use the existing append-only import receipt table, not a new history store.
      // Report partial/unconfirmed persistence honestly; there is no cross-table
      // transaction in the existing client path.
      const receiptRef = `WAYBACK-${crypto.randomUUID()}`;
      let receiptAcknowledged = false;
      try {
        const saved = await context.supabase.from("receipts").insert({
          receipt_kind: "import",
          receipt_ref: receiptRef,
          subject: `${WAYBACK_IMPORT_OPERATION}@${decision.target.exactIdentifier}`,
          outcome: historical.witness.result.present ? "declared" : "status-unknown",
          detail: JSON.parse(JSON.stringify(historical.witness)) as Json,
          content_hash: historical.contentHash,
          issued_by: context.userId,
        }).select("id").single();
        if (saved.error || !saved.data) {
          return {
            ok: false as const,
            code: "historical_receipt_unconfirmed",
            reason: `Receipt persistence not acknowledged for ${receiptRef}; inspect audit before retrying.`,
          };
        }
        receiptAcknowledged = true;
        const [invocation, audit] = await Promise.all([
          context.supabase.from("broker_invocations").insert({
            operation_id: decision.operation.id,
            target_id: decision.target.id,
            actor_user_id: context.userId,
            parameters: {
              requestedTimestamp: historical.witness.requestedTimestamp,
              sourceResponseSha256: historical.witness.sourceResponseSha256,
            },
            outcome: "completed",
            duration_ms: Date.now() - started,
            output_bytes: bounded.bytes,
          }),
          context.supabase.from("audit_events").insert({
            event_kind: "broker.completed",
            actor_user_id: context.userId,
            subject: `${WAYBACK_IMPORT_OPERATION}@${decision.target.exactIdentifier}`,
            decision: "completed",
            detail: {
              receiptRef,
              contentHash: historical.contentHash,
              standing: historical.witness.truthStanding,
            },
          }),
        ]);
        if (invocation.error || audit.error) {
          return {
            ok: false as const,
            code: "historical_receipt_partial",
            reason: `${receiptRef} was acknowledged, but invocation/audit persistence was not fully acknowledged. Inspect the append-only trail before retrying.`,
          };
        }
        return {
          ok: true as const,
          receiptRef,
          summary: bounded.output,
          notes,
          findingsRecorded: 0,
        };
      } catch {
        return {
          ok: false as const,
          code: receiptAcknowledged ? "historical_receipt_partial" : "historical_receipt_unconfirmed",
          reason: `${receiptRef}: persistence acknowledgement incomplete. Inspect the trail before retrying.`,
        };
      }
    }
    const receiptRef = `SCAN-${decision.operation.id}-${Date.now().toString(36).toUpperCase()}`;

    await context.supabase.from("broker_invocations").insert({
      operation_id: decision.operation.id,
      target_id: decision.target.id,
      actor_user_id: context.userId,
      parameters: redact(decision.parameters),
      outcome: "completed",
      duration_ms: Date.now() - started,
      output_bytes: bounded.bytes,
    });
    await context.supabase.from("receipts").insert({
      receipt_kind: "scan",
      receipt_ref: receiptRef,
      subject: `${decision.operation.id}@${decision.target.exactIdentifier}`,
      outcome: "completed",
      detail: { summary: bounded.output, notes, findingsRecorded: recordedFindings },
      issued_by: context.userId,
    });
    await context.supabase.from("audit_events").insert({
      event_kind: "broker.completed",
      actor_user_id: context.userId,
      subject: `${decision.operation.id}@${decision.target.exactIdentifier}`,
      decision: "completed",
      detail: { receiptRef, findingsRecorded: recordedFindings },
    });

    return {
      ok: true as const,
      receiptRef,
      summary: bounded.output,
      notes,
      findingsRecorded: recordedFindings,
    };
  });

function redact(parameters: Record<string, unknown>): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(parameters)) {
    if (typeof value === "string") {
      out[key] = value.length > 200 ? `[${value.length} chars withheld]` : value;
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      out[key] = value;
    } else {
      out[key] = "[non-scalar parameter withheld]";
    }
  }
  return out;
}

function parseManifest(content: string): { name: string; version: string }[] {
  try {
    const parsed = JSON.parse(content) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return [
      ...Object.entries(parsed.dependencies ?? {}),
      ...Object.entries(parsed.devDependencies ?? {}),
    ].map(([name, version]) => ({ name, version: String(version).replace(/^[\^~>=<\s]+/, "") }));
  } catch {
    return content
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"))
      .map((line) => {
        const [name, version] = line.split(/==|@|\s+/);
        return { name: (name ?? line).trim(), version: (version ?? "unknown").trim() };
      })
      .filter((dep) => dep.name.length > 0)
      .slice(0, 500);
  }
}

type AdvisoryResult =
  | { ok: true; vulnerabilities: OsvVulnerability[] }
  | { ok: false; unavailabilityKind: string; reason: string };

async function lookupAdvisories(params: {
  ecosystem: string;
  packageName: string;
  packageVersion: string;
}): Promise<AdvisoryResult> {
  const ecosystemMap: Record<string, string> = {
    npm: "npm",
    pypi: "PyPI",
    cargo: "crates.io",
    go: "Go",
    maven: "Maven",
    nuget: "NuGet",
    rubygems: "RubyGems",
  };
  try {
    const response = await fetch("https://api.osv.dev/v1/query", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        version: params.packageVersion,
        package: { name: params.packageName, ecosystem: ecosystemMap[params.ecosystem] ?? params.ecosystem },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      return {
        ok: false,
        unavailabilityKind: "not-locatable",
        reason: `The advisory source answered with status ${response.status}. No conclusion about this package is recorded.`,
      };
    }
    const body = (await response.json()) as { vulns?: OsvVulnerability[] };
    return { ok: true, vulnerabilities: (body.vulns ?? []).slice(0, 25) };
  } catch (error) {
    return {
      ok: false,
      unavailabilityKind: "status-unknown",
      reason: `The advisory source could not be reached (${
        error instanceof Error ? error.message : "unknown error"
      }). Unreachable is not "clean".`,
    };
  }
}

function firstFixedVersion(vuln: OsvVulnerability): string | undefined {
  for (const affected of vuln.affected ?? []) {
    for (const range of affected.ranges ?? []) {
      for (const event of range.events ?? []) {
        if (event.fixed) return event.fixed;
      }
    }
  }
  return undefined;
}

function normaliseSeverity(score: string | undefined): string {
  if (!score) return "unknown";
  const upper = score.toUpperCase();
  if (upper.includes("CRITICAL")) return "critical";
  if (upper.includes("HIGH")) return "high";
  if (upper.includes("MODERATE") || upper.includes("MEDIUM")) return "medium";
  if (upper.includes("LOW")) return "low";
  return "unknown";
}
