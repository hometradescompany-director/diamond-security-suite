import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell, PageHeading } from "@/components/app-shell";
import { Standing } from "@/components/standing";
import { getAuthorityContext } from "@/lib/authority.functions";
import { invokeOperation } from "@/lib/broker.functions";
import { OPERATIONS } from "@/modules/command-broker/operations";

export const Route = createFileRoute("/_authenticated/operations")({
  head: () => ({
    meta: [
      { title: "Operations — Diamond Security Suite" },
      {
        name: "description",
        content:
          "Run fixed, catalogued defensive operations through the command broker. Every refusal and every result is receipted.",
      },
      { property: "og:title", content: "Operations — Diamond Security Suite" },
      {
        property: "og:description",
        content: "Run fixed, catalogued defensive operations through the command broker.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OperationsPage,
});

const ECOSYSTEMS = ["npm", "pypi", "cargo", "go", "maven", "nuget", "rubygems"] as const;

function OperationsPage() {
  const fetchContext = useServerFn(getAuthorityContext);
  const invoke = useServerFn(invokeOperation);
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["authority"], queryFn: () => fetchContext() });

  const [operationId, setOperationId] = useState(OPERATIONS[0]!.id);
  const [targetId, setTargetId] = useState("");
  const [result, setResult] = useState<{ tone: string; text: string; notes?: string[] } | null>(null);

  const mutation = useMutation({
    mutationFn: (input: { targetId: string; operationId: string; parameters: Record<string, unknown> }) =>
      invoke({ data: input }),
    onSuccess: (outcome) => {
      if (outcome.ok) {
        setResult({ tone: "completed", text: `${outcome.receiptRef} — ${outcome.summary}`, notes: outcome.notes });
        toast.success("Operation completed and receipted.");
      } else {
        setResult({ tone: "refused", text: `${outcome.code}: ${outcome.reason}` });
        toast.error("Refused. The refusal is recorded.");
      }
      void queryClient.invalidateQueries({ queryKey: ["audit"] });
      void queryClient.invalidateQueries({ queryKey: ["provenance"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const operation = OPERATIONS.find((op) => op.id === operationId)!;
  const acceptedTargets = (data?.targets ?? []).filter((target) => target.effectiveStatus === "accepted");

  return (
    <AppShell>
      <PageHeading title="Operations" standing="fixed catalogue only">
        There is no free-form command anywhere in this system. Only the operations below exist, each with a typed
        parameter schema and a declared reach. Refusal happens before any work begins, and the refusal itself is
        recorded.
      </PageHeading>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <aside className="space-y-2">
          {OPERATIONS.map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setOperationId(op.id)}
              className={`w-full rounded-md border p-4 text-left transition-colors ${
                op.id === operationId ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-accent"
              }`}
            >
              <p className="font-mono text-xs text-primary">{op.id}</p>
              <p className="mt-1 text-sm font-medium">{op.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{op.description}</p>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                reach: {op.blastRadius.replace(/_/g, " ")} · network: {op.reachesNetwork ? "yes" : "no"}
              </p>
            </button>
          ))}
        </aside>

        <section className="rounded-md border border-border bg-card p-5">
          <h2 className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Run {operation.id}</h2>

          {acceptedTargets.length === 0 ? (
            <p className="mt-4 rounded-sm border border-dashed border-border p-4 text-sm text-muted-foreground">
              No target currently holds the standing <em>accepted</em>. Until one does, every operation here refuses.
            </p>
          ) : null}

          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const parameters: Record<string, unknown> = {};
              if (operation.id === "sbom.inventory") {
                parameters['format'] = String(form.get("format"));
                parameters['documentName'] = String(form.get("documentName"));
                parameters['content'] = String(form.get("content"));
              } else if (operation.id === "sbom.compare") {
                parameters['format'] = String(form.get("format"));
                parameters['baselineName'] = String(form.get("baselineName"));
                parameters['baselineContent'] = String(form.get("baselineContent"));
                parameters['currentName'] = String(form.get("currentName"));
                parameters['currentContent'] = String(form.get("currentContent"));
              } else if (operation.id === "inventory.dependencies") {
                parameters['manifestPath'] = String(form.get("manifestPath"));
                parameters['manifestContent'] = String(form.get("manifestContent"));
                parameters['ecosystem'] = String(form.get("ecosystem"));
              } else if (operation.id === "advisory.lookup") {
                parameters['ecosystem'] = String(form.get("ecosystem"));
                parameters['packageName'] = String(form.get("packageName"));
                parameters['packageVersion'] = String(form.get("packageVersion"));
              } else if (operation.id === "intelligence.enrich_cve") {
                parameters['cve'] = String(form.get("cve"));
              } else if (operation.id === "signature.scan_text") {
                parameters['subject'] = String(form.get("subject"));
                parameters['content'] = String(form.get("content"));
              } else if (operation.id === "remediation.plan") {
                parameters['findingId'] = String(form.get("findingId"));
                parameters['owner'] = String(form.get("owner"));
                parameters['targetDate'] = String(form.get("targetDate") ?? "");
                parameters['notes'] = String(form.get("notes") ?? "");
              } else if (operation.id === "remediation.mark_ready_for_retest") {
                parameters['findingId'] = String(form.get("findingId"));
                parameters['changeSummary'] = String(form.get("changeSummary"));
                parameters['evidenceReference'] = String(form.get("evidenceReference"));
              } else {
                parameters['title'] = String(form.get("title"));
                parameters['observation'] = String(form.get("observation"));
                parameters['severity'] = String(form.get("severity"));
                parameters['confidence'] = Number(form.get("confidence"));
                parameters['remediation'] = String(form.get("remediation") ?? "");
              }
              mutation.mutate({ targetId, operationId: operation.id, parameters });
            }}
          >
            <Field label="Target">
              <select
                required
                value={targetId}
                onChange={(event) => setTargetId(event.target.value)}
                className="w-full rounded-sm border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select an authorised target…</option>
                {(data?.targets ?? []).map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label} — {target.effectiveStatus}
                  </option>
                ))}
              </select>
            </Field>

            {operation.id === "sbom.inventory" ? (
              <>
                <Field label="Format">
                  <select name="format" className={inputClass}>
                    {["auto", "cyclonedx", "spdx"].map((format) => <option key={format}>{format}</option>)}
                  </select>
                </Field>
                <Field label="Document name">
                  <input name="documentName" required placeholder="bom.json" className={inputClass} />
                </Field>
                <Field label="SBOM JSON">
                  <textarea name="content" required rows={12} className={`${inputClass} font-mono text-xs`} />
                </Field>
              </>
            ) : null}

            {operation.id === "sbom.compare" ? (
              <>
                <Field label="Format">
                  <select name="format" className={inputClass}>
                    {["auto", "cyclonedx", "spdx"].map((format) => <option key={format}>{format}</option>)}
                  </select>
                </Field>
                <Field label="Baseline name">
                  <input name="baselineName" required placeholder="bom-before.json" className={inputClass} />
                </Field>
                <Field label="Baseline SBOM JSON">
                  <textarea name="baselineContent" required rows={8} className={`${inputClass} font-mono text-xs`} />
                </Field>
                <Field label="Current name">
                  <input name="currentName" required placeholder="bom-current.json" className={inputClass} />
                </Field>
                <Field label="Current SBOM JSON">
                  <textarea name="currentContent" required rows={8} className={`${inputClass} font-mono text-xs`} />
                </Field>
              </>
            ) : null}

            {operation.id === "inventory.dependencies" ? (
              <>
                <Field label="Manifest path">
                  <input name="manifestPath" required defaultValue="package.json" className={inputClass} />
                </Field>
                <Field label="Ecosystem">
                  <select name="ecosystem" className={inputClass}>
                    {ECOSYSTEMS.map((eco) => (
                      <option key={eco}>{eco}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Manifest content">
                  <textarea name="manifestContent" required rows={8} className={`${inputClass} font-mono text-xs`} />
                </Field>
              </>
            ) : null}

            {operation.id === "advisory.lookup" ? (
              <>
                <Field label="Ecosystem">
                  <select name="ecosystem" className={inputClass}>
                    {ECOSYSTEMS.map((eco) => (
                      <option key={eco}>{eco}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Package">
                  <input name="packageName" required placeholder="lodash" className={inputClass} />
                </Field>
                <Field label="Version">
                  <input name="packageVersion" required placeholder="4.17.20" className={inputClass} />
                </Field>
              </>
            ) : null}

            {operation.id === "intelligence.enrich_cve" ? (
              <>
                <Field label="CVE identifier">
                  <input name="cve" required placeholder="CVE-2024-12345" className={inputClass} />
                </Field>
                <p className="rounded-sm border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
                  Read-only correlation across registered public intelligence providers. No request is sent to the target.
                </p>
              </>
            ) : null}

            {operation.id === "signature.scan_text" ? (
              <>
                <Field label="Subject">
                  <input name="subject" required placeholder="uploaded-config.txt" className={inputClass} />
                </Field>
                <Field label="Text to inspect">
                  <textarea name="content" required rows={8} className={`${inputClass} font-mono text-xs`} />
                </Field>
              </>
            ) : null}

            {operation.id === "remediation.plan" ? (
              <>
                <Field label="Finding ID">
                  <input name="findingId" required placeholder="UUID of an existing finding" className={inputClass} />
                </Field>
                <Field label="Owner">
                  <input name="owner" required placeholder="security-team" className={inputClass} />
                </Field>
                <Field label="Target date">
                  <input name="targetDate" placeholder="2026-10-01" className={inputClass} />
                </Field>
                <Field label="Notes">
                  <textarea name="notes" rows={4} className={inputClass} />
                </Field>
              </>
            ) : null}

            {operation.id === "remediation.mark_ready_for_retest" ? (
              <>
                <Field label="Finding ID">
                  <input name="findingId" required placeholder="UUID of an existing finding" className={inputClass} />
                </Field>
                <Field label="Change summary">
                  <textarea
                    name="changeSummary"
                    required
                    rows={5}
                    placeholder="Describe exactly what changed."
                    className={inputClass}
                  />
                </Field>
                <Field label="Evidence reference">
                  <input
                    name="evidenceReference"
                    required
                    placeholder="commit, deployment, ticket, change record..."
                    className={inputClass}
                  />
                </Field>
                <p className="rounded-sm border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
                  This only records readiness for retest. It cannot mark a finding verified.
                </p>
              </>
            ) : null}

            {operation.id === "posture.record_observation" ? (
              <>
                <Field label="Title">
                  <input name="title" required className={inputClass} />
                </Field>
                <Field label="Observation">
                  <textarea name="observation" required rows={4} className={inputClass} />
                </Field>
                <Field label="Severity">
                  <select name="severity" className={inputClass}>
                    {["info", "low", "medium", "high", "critical"].map((severity) => (
                      <option key={severity}>{severity}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Confidence (0–1)">
                  <input name="confidence" type="number" step="0.1" min="0" max="1" defaultValue="0.4" className={inputClass} />
                </Field>
                <Field label="Remediation">
                  <textarea name="remediation" rows={3} className={inputClass} />
                </Field>
              </>
            ) : null}

            <button
              type="submit"
              disabled={mutation.isPending || !targetId}
              className="rounded-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {mutation.isPending ? "Running…" : "Submit to the broker"}
            </button>
          </form>

          {result ? (
            <div className="mt-6 rounded-sm border border-border bg-background p-4">
              <Standing value={result.tone} />
              <p className="mt-3 text-sm leading-relaxed">{result.text}</p>
              {result.notes?.length ? (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {result.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}

const inputClass =
  "w-full rounded-sm border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
