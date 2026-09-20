import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { AppShell, PageHeading } from "@/components/app-shell";
import { FieldRow, Standing } from "@/components/standing";
import { getProvenance } from "@/lib/provenance.functions";
import { SEED_REGISTER } from "@/modules/provenance/seeds";

export const Route = createFileRoute("/_authenticated/provenance")({
  head: () => ({
    meta: [
      { title: "Provenance and standing — Diamond Security Suite" },
      {
        name: "description",
        content:
          "Imported lineage, preserved standings, defensive control tiers and the typed absences this system refuses to paper over.",
      },
      { property: "og:title", content: "Provenance and standing — Diamond Security Suite" },
      {
        property: "og:description",
        content: "Imported lineage, preserved standings, control tiers and typed absences.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProvenancePage,
});

function ProvenancePage() {
  const fetchProvenance = useServerFn(getProvenance);
  const { data } = useQuery({ queryKey: ["provenance"], queryFn: () => fetchProvenance() });

  return (
    <AppShell>
      <PageHeading title="Provenance and standing" standing="import is not promotion">
        This suite inherited its bounded Diamond module from the Atlas project at commit 5a1c032e. Copying a record does
        not raise its standing: what arrived established stays established, and what arrived deferred stays deferred.
      </PageHeading>

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Inherited seeds</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {SEED_REGISTER.map((seed) => (
            <article key={seed.id} className="rounded-md border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-medium">{seed.name}</h3>
                <Standing value={seed.standing} />
              </div>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">{seed.id}</p>
              <p className="mt-3 text-sm leading-relaxed text-foreground/85">{seed.notes}</p>
              <div className="mt-3">
                <FieldRow label="Runtime ceiling">
                  <span className="font-mono text-xs">{seed.runtimeCeiling}</span>
                </FieldRow>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Recorded lineage ({data?.records.length ?? 0})
        </h2>
        <div className="space-y-3">
          {(data?.records ?? []).map((record) => (
            <article key={record.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs text-primary">{record.subject_id}</p>
                <Standing value={record.current_standing} />
              </div>
              <div className="mt-2">
                <FieldRow label="Source">
                  {record.source_project} @ <span className="font-mono text-xs">{record.source_commit ?? "—"}</span>
                </FieldRow>
                <FieldRow label="On arrival">
                  <Standing value={record.original_standing} />
                </FieldRow>
                <FieldRow label="Adaptation">{record.transformation_notes}</FieldRow>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Typed absences ({data?.absences.length ?? 0})
        </h2>
        <p className="mb-3 max-w-3xl text-sm text-muted-foreground">
          These are the things this system does not have. Naming them is the point: an unnamed gap eventually gets read
          as a capability.
        </p>
        <div className="space-y-2">
          {(data?.absences ?? []).map((absence) => (
            <article key={absence.id} className="rounded-md border border-absent/40 bg-absent/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{absence.subject}</p>
                <Standing value={absence.absence_kind.replace(/-/g, "_")} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{absence.note}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Defensive controls ({data?.controls.length ?? 0})
        </h2>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Control</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Evaluation</th>
                <th className="px-3 py-2">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {(data?.controls ?? []).map((control) => (
                <tr key={control.id} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <p className="font-medium">{control.label}</p>
                    <p className="text-xs text-muted-foreground">{control.description}</p>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{control.tier_rank}</td>
                  <td className="px-3 py-2">
                    <Standing value={control.evaluation_state} />
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">{control.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Findings ({data?.findings.length ?? 0})
        </h2>
        <div className="space-y-2">
          {(data?.findings ?? []).map((finding) => (
            <article key={finding.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{finding.title}</p>
                <span className="flex gap-2">
                  <Standing value={finding.severity} />
                  <Standing value={finding.standing} />
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{finding.observation}</p>
              <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                confidence {finding.confidence} · remediation {finding.remediation_state} · {finding.provenance}
              </p>
            </article>
          ))}
          {data && data.findings.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
              No findings recorded yet.
            </p>
          ) : null}
        </div>
      </section>
    </AppShell>
  );
}
