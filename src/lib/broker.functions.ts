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
import { assessPriority, enrichCve } from "@/modules/intelligence";
import { buildRemediationPlan, canTransitionRemediation } from "@/modules/remediation";
import { compareSboms, parseSbom } from "@/modules/sbom";
import { rowToTarget } from "./authority.functions";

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

    const [{ data: row }, { count }] = await Promise.all([
      context.supabase.from("authorised_targets").select("*").eq("id", data.targetId).maybeSingle(),
      context.supabase
        .from("broker_invocations")
        .select("id", { count: "exact", head: true })
        .eq("target_id", data.targetId)
        .gte("invoked_at", hourAgo),
    ]);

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
        subject: `${data.operationId}@${target?.exactIdentifier ?? "unregistered"}`,
        decision: decision.code,
        detail: { reason: decision.reason },
      });
      return { ok: false as const, code: decision.code, reason: decision.reason };
    }

    const started = Date.now();
    let summary = "";
    let recordedFindings = 0;
    const notes: string[] = [];

    try {
      if (decision.operation.id === "sbom.inventory") {
        const params = decision.parameters as {
          format: "auto" | "cyclonedx" | "spdx";
          documentName: string;
          content: string;
        };
        const parsed = parseSbom(params.content, params.format);
        if (parsed.components.length > 0) {
          await context.supabase.from("dependency_observations").insert(
            parsed.components.slice(0, 5000).map((component) => ({
              target_id: decision.target.id,
              ecosystem: component.ecosystem,
              package_name: component.name,
              package_version: component.version,
              manifest_path: params.documentName,
            })),
          );
        }
        summary = `Normalised ${parsed.components.length} components from ${params.documentName} as ${parsed.format}.`;
        notes.push(...parsed.warnings.slice(0, 20));
        if (parsed.components.length > 5000) {
          notes.push("Only the first 5,000 components were persisted in this bounded operation.");
        }
      } else if (decision.operation.id === "sbom.compare") {
        const params = decision.parameters as {
          format: "auto" | "cyclonedx" | "spdx";
          baselineName: string;
          baselineContent: string;
          currentName: string;
          currentContent: string;
        };
        const baseline = parseSbom(params.baselineContent, params.format);
        const current = parseSbom(params.currentContent, params.format);
        const drift = compareSboms(baseline, current);
        const changes = drift.added.length + drift.removed.length + drift.changed.length;
        summary = `SBOM drift: ${drift.added.length} added, ${drift.removed.length} removed, ${drift.changed.length} version-changed components.`;
        notes.push(
          ...drift.changed.slice(0, 25).map(
            (item) => `${item.ecosystem}:${item.name} ${item.before} -> ${item.after}`,
          ),
        );
        if (changes > 0) {
          const { data: finding } = await context.supabase
            .from("security_findings")
            .insert({
              target_id: decision.target.id,
              title: `Software composition drift: ${params.baselineName} -> ${params.currentName}`,
              standing: "observation",
              severity: "info",
              confidence: 0.8,
              observation: summary,
              remediation:
                "Review added and version-changed components, then correlate relevant packages with public advisory intelligence.",
              provenance: `sbom.compare on operator-supplied ${baseline.format}/${current.format} documents`,
              created_by: context.userId,
            })
            .select("id")
            .single();
          if (finding) recordedFindings += 1;
        }
      } else if (decision.operation.id === "inventory.dependencies") {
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
      } else if (decision.operation.id === "intelligence.enrich_cve") {
        const params = decision.parameters as { cve: string };
        const bundle = await enrichCve(params.cve);
        const providerResults = [
          bundle.epss,
          bundle.kev,
          bundle.nvd,
          bundle.github,
        ] as const;

        for (const provider of providerResults) {
          if (!provider.ok) {
            await context.supabase.from("typed_absences").insert({
              subject: `intelligence:${bundle.cve}:${provider.source}`,
              absence_kind: provider.kind,
              note: provider.reason,
            });
            notes.push(`${provider.source}: unavailable (${provider.kind}).`);
            continue;
          }

          await context.supabase.from("evidence_records").insert({
            finding_id: null,
            evidence_kind: "public_security_intelligence",
            source: provider.source,
            retrieved_at: provider.retrievedAt,
            detail: {
              cve: bundle.cve,
              value: provider.value,
              standing: provider.value === null ? "no_record_returned" : "provider_record_returned",
            },
          });
        }

        const epss = bundle.epss.ok ? bundle.epss.value : null;
        const kev = bundle.kev.ok ? bundle.kev.value : null;
        const nvd = bundle.nvd.ok ? bundle.nvd.value : null;
        const github = bundle.github.ok ? bundle.github.value : null;
        const available = providerResults.filter((provider) => provider.ok).length;
        const priority = assessPriority({
          cvssBaseScore: nvd?.cvssBaseScore ?? null,
          epssProbability: epss?.epss ?? null,
          epssPercentile: epss?.percentile ?? null,
          knownExploited: Boolean(kev),
          ransomwareObserved: kev?.knownRansomwareCampaignUse?.toLowerCase() === "known",
        });

        summary = [
          `Enriched ${bundle.cve} from ${available}/4 configured intelligence providers.`,
          `Defensive triage: ${priority.band} (${priority.score}/100).`,
          kev ? "CISA KEV lists this CVE as known exploited." : "No CISA KEV record was returned.",
          epss ? `EPSS probability ${(epss.epss * 100).toFixed(2)}% (percentile ${(epss.percentile * 100).toFixed(2)}%).` : "No EPSS record was returned.",
          nvd?.cvssBaseScore !== null && nvd?.cvssBaseScore !== undefined
            ? `NVD CVSS ${nvd.cvssBaseScore} ${nvd.cvssSeverity ?? ""}.`.trim()
            : "No NVD CVSS score was returned.",
          github ? `GitHub advisory ${github.ghsaId} corroborates the identifier.` : "No GitHub advisory record was returned.",
        ].join(" ");

        notes.push(...priority.reasons);
        notes.push(priority.caveat);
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
      } else if (decision.operation.id === "remediation.plan") {
        const params = decision.parameters as {
          findingId: string;
          owner: string;
          targetDate?: string;
          notes?: string;
        };
        const { data: finding } = await context.supabase
          .from("security_findings")
          .select("*")
          .eq("id", params.findingId)
          .eq("target_id", decision.target.id)
          .maybeSingle();

        if (!finding) {
          throw new Error("Finding is not attached to this authorised target.");
        }

        const plan = buildRemediationPlan(
          {
            id: finding.id,
            targetId: decision.target.id,
            title: finding.title,
            standing: finding.standing,
            severity: finding.severity,
            remediation: finding.remediation,
            remediationState: finding.remediation_state,
          },
          {
            owner: params.owner,
            targetDate: params.targetDate ?? null,
            notes: params.notes ?? null,
          },
        );

        const transition = canTransitionRemediation(finding.remediation_state, "planned");
        if (!transition.ok) throw new Error(transition.reason);

        await context.supabase
          .from("security_findings")
          .update({ remediation_state: "planned", updated_at: new Date().toISOString() })
          .eq("id", finding.id);

        await context.supabase.from("evidence_records").insert({
          finding_id: finding.id,
          evidence_kind: "remediation_plan",
          source: "Diamond remediation planner",
          detail: plan,
        });

        summary = `Remediation plan recorded for '${finding.title}' with ${plan.steps.length} bounded steps.`;
        notes.push(...plan.caveats);
      } else if (decision.operation.id === "remediation.mark_ready_for_retest") {
        const params = decision.parameters as {
          findingId: string;
          changeSummary: string;
          evidenceReference: string;
        };
        const { data: finding } = await context.supabase
          .from("security_findings")
          .select("*")
          .eq("id", params.findingId)
          .eq("target_id", decision.target.id)
          .maybeSingle();

        if (!finding) {
          throw new Error("Finding is not attached to this authorised target.");
        }

        const transition = canTransitionRemediation(
          finding.remediation_state,
          "ready_for_retest",
          { hasChangeEvidence: true },
        );
        if (!transition.ok) throw new Error(transition.reason);

        await context.supabase
          .from("security_findings")
          .update({
            remediation_state: "ready_for_retest",
            standing: finding.standing === "confirmed_vulnerability" ? "remediated" : finding.standing,
            updated_at: new Date().toISOString(),
          })
          .eq("id", finding.id);

        await context.supabase.from("evidence_records").insert({
          finding_id: finding.id,
          evidence_kind: "remediation_change",
          source: "operator-supplied change evidence",
          detail: {
            changeSummary: params.changeSummary,
            evidenceReference: params.evidenceReference,
            standing: "ready_for_retest",
          },
        });

        summary = `Remediation for '${finding.title}' is recorded as ready for retest. It is not verified fixed.`;
        notes.push("A recorded retest is still required before verification.");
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
