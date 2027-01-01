import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell, PageHeading } from "@/components/app-shell";
import { Standing } from "@/components/standing";
import { getAuditTrail } from "@/lib/authority.functions";
import { summariseAuditTrail } from "@/lib/audit-summary.functions";

export const Route = createFileRoute("/_authenticated/audit")({
  head: () => ({
    meta: [
      { title: "Audit and receipts — Diamond Security Suite" },
      {
        name: "description",
        content:
          "The append-only record of every authorisation decision, broker invocation and refusal. Records cannot be edited or deleted.",
      },
      { property: "og:title", content: "Audit and receipts — Diamond Security Suite" },
      {
        property: "og:description",
        content: "The append-only record of every authorisation decision, broker invocation and refusal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuditPage,
});

function AuditPage() {
  const fetchTrail = useServerFn(getAuditTrail);
  const { data, isLoading } = useQuery({ queryKey: ["audit"], queryFn: () => fetchTrail() });

  const summarise = useServerFn(summariseAuditTrail);
  const [summary, setSummary] = useState<{ text: string; entries: number; at: string } | null>(null);
  const summaryMutation = useMutation({
    mutationFn: () => summarise(),
    onSuccess: (result) => {
      if (result.ok) {
        setSummary({ text: result.summary, entries: result.entriesConsidered, at: result.generatedAt });
      } else {
        toast.error(result.reason);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <AppShell>
      <PageHeading title="Audit and receipts" standing="append only — enforced in the database">
        Every record below can be added and never changed. Edits and deletions are rejected by the database itself, not
        merely by this application, so a privileged application path cannot quietly rewrite history.
      </PageHeading>

      {isLoading ? <p className="text-sm text-muted-foreground">Reading the trail…</p> : null}

      <section className="mb-10 rounded-md border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            Plain-language summary
          </h2>
          <button
            type="button"
            disabled={summaryMutation.isPending}
            onClick={() => summaryMutation.mutate()}
            className="rounded-sm border border-border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors hover:bg-accent disabled:opacity-50"
          >
            {summaryMutation.isPending ? "Reading…" : summary ? "Summarise again" : "Explain this trail"}
          </button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          A written explanation of which checks held, which refused, and the evidence behind each decision. It is an
          explanation of the trail, never part of it — the records themselves stay exactly as written.
        </p>
        {summary ? (
          <div className="mt-4 border-t border-border pt-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              {summary.entries} entries read · {new Date(summary.at).toLocaleString()}
            </p>
            <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{summary.text}</div>
          </div>
        ) : null}
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-sm font-medium">Historical trust · Wayback anchors</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Requested time, archive-reported capture time and Diamond recording time are
          separate. These declarations are not page verification or an authority decision.
          This is a projection of the latest 50 Wayback receipts, not a complete historical census.
        </p>
        {data?.historicalTimelineState === "unavailable" ? (
          <p className="text-sm text-muted-foreground">Receipt window unavailable.</p>
        ) : null}
        {data?.historicalTimelineState === "bounded" && data.historicalTimeline.length === 0 ? (
          <p className="text-sm text-muted-foreground">No historical anchors in this receipt window.</p>
        ) : null}
        <div className="space-y-2">
          {(data?.historicalTimeline ?? []).map((anchor) => (
            <article key={anchor.receiptRef} className="rounded-md border border-border bg-card p-4">
              <p className="break-all font-mono text-xs text-primary">{anchor.receiptRef}</p>
              <Standing value={anchor.standing} />
              {"requestedAt" in anchor ? (
                <>
                  <p className="mt-2 break-all text-sm">{anchor.targetUrl}</p>
                  <dl className="mt-2 grid gap-1 font-mono text-xs text-muted-foreground">
                    <dt>Requested (UTC)</dt><dd>{anchor.requestedAt}</dd>
                    <dt>Capture reported (UTC)</dt><dd>{anchor.capturedAt ?? "Not returned"}</dd>
                    <dt>Recorded (UTC)</dt><dd>{anchor.observedAt}</dd>
                    <dt>Offset from requested</dt>
                    <dd>{anchor.offsetSeconds === null ? "Unknown" : `${anchor.offsetSeconds} seconds`}</dd>
                  </dl>
                  <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
                    Integrity digest {anchor.contentHash}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  This receipt could not be verified against its stored content digest or schema.
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Receipts ({data?.receipts.length ?? 0})
        </h2>
        <div className="space-y-2">
          {(data?.receipts ?? []).map((receipt) => (
            <article key={receipt.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs text-primary">{receipt.receipt_ref}</p>
                <Standing value={receipt.outcome} />
              </div>
              <p className="mt-2 text-sm">{receipt.subject}</p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                {receipt.receipt_kind} · {new Date(receipt.issued_at).toLocaleString()}
              </p>
              <pre className="mt-3 overflow-x-auto rounded-sm bg-background p-3 font-mono text-[11px] text-muted-foreground">
                {JSON.stringify(receipt.detail, null, 2)}
              </pre>
            </article>
          ))}
          {data && data.receipts.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
              No receipts yet.
            </p>
          ) : null}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Broker invocations ({data?.invocations.length ?? 0})
        </h2>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Operation</th>
                <th className="px-3 py-2">Outcome</th>
                <th className="px-3 py-2">Refusal</th>
              </tr>
            </thead>
            <tbody>
              {(data?.invocations ?? []).map((invocation) => (
                <tr key={invocation.id} className="border-t border-border">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-muted-foreground">
                    {new Date(invocation.invoked_at).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{invocation.operation_id}</td>
                  <td className="px-3 py-2">
                    <Standing value={invocation.outcome} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {invocation.refusal_reason ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Audit events ({data?.events.length ?? 0})
        </h2>
        <ol className="space-y-2">
          {(data?.events ?? []).map((event) => (
            <li key={event.id} className="rounded-md border border-border bg-card p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xs text-primary">{event.event_kind}</span>
                <Standing value={event.decision} />
                <span className="font-mono text-[11px] text-muted-foreground">
                  {new Date(event.occurred_at).toLocaleString()}
                </span>
              </div>
              <p className="mt-1 text-sm text-foreground/90">{event.subject}</p>
            </li>
          ))}
        </ol>
      </section>
    </AppShell>
  );
}
