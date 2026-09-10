import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell, PageHeading } from "@/components/app-shell";
import { FieldRow, Standing } from "@/components/standing";
import {
  claimTarget,
  confirmStewardship,
  decideTarget,
  getAuthorityContext,
  requestStewardshipChallenge,
  type ClaimTargetInput,
  type ConfirmStewardshipInput,
  type DecideTargetInput,
} from "@/lib/authority.functions";

export const Route = createFileRoute("/_authenticated/console")({
  head: () => ({
    meta: [
      { title: "Authority register — Diamond Security Suite" },
      {
        name: "description",
        content:
          "Claim, approve, revoke and inspect authorised targets. A claim is never an authorisation, and no one approves their own claim.",
      },
      { property: "og:title", content: "Authority register — Diamond Security Suite" },
      {
        property: "og:description",
        content: "Claim, approve, revoke and inspect authorised targets under recorded, evidenced approval.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ConsolePage,
});

function ConsolePage() {
  const fetchContext = useServerFn(getAuthorityContext);
  const claim = useServerFn(claimTarget);
  const decide = useServerFn(decideTarget);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["authority"], queryFn: () => fetchContext() });

  const [evidenceById, setEvidenceById] = useState<Record<string, string>>({});

  const claimMutation = useMutation({
    mutationFn: (input: ClaimTargetInput) => claim({ data: input }),
    onSuccess: (result) => {
      if (result.ok) {
        toast.success(`Claim recorded (${result.receiptRef}). It is not yet an authorisation.`);
        void queryClient.invalidateQueries({ queryKey: ["authority"] });
      } else {
        toast.error(result.reason);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });


  const decideMutation = useMutation({
    mutationFn: (input: DecideTargetInput) => decide({ data: input }),
    onSuccess: (result) => {
      if (result.ok) {
        toast.success(`${result.standing} — receipt ${result.receiptRef}`);
        void queryClient.invalidateQueries({ queryKey: ["authority"] });
      } else {
        toast.error(result.reason);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <AppShell>
      <PageHeading title="Authority register" standing="fail closed by default">
        Nothing in this system can be touched unless it appears here with the standing <em>accepted</em>, inside its
        window, for an operation on its permitted list. A claim records who asked; an approval records who agreed. They
        are never the same act, and by default they may not be the same person.
      </PageHeading>

      {isLoading ? <p className="text-sm text-muted-foreground">Reading the register…</p> : null}

      {data ? (
        <>
          <section className="mb-8 rounded-md border border-border bg-card p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Your standing</h2>
            <div className="mt-3">
              <FieldRow label="Roles">
                {data.roles.length === 0 ? (
                  <span className="text-muted-foreground">
                    None recorded. You may claim targets; you may not approve them.
                  </span>
                ) : (
                  <span className="flex flex-wrap gap-2">
                    {data.roles.map((role) => (
                      <Standing key={role} value={role} />
                    ))}
                  </span>
                )}
              </FieldRow>
              <FieldRow label="Approver">
                <Standing value={data.canApprove ? "accepted" : "refused"} />
              </FieldRow>
              <FieldRow label="Bootstrap">
                {data.singleOwnerBootstrap ? (
                  <span className="text-deferred">
                    Single-owner bootstrap is recorded as active. Self-approval is permitted and every use of it is
                    marked on the receipt.
                  </span>
                ) : (
                  <span className="text-muted-foreground">{data.bootstrapReason}</span>
                )}
              </FieldRow>
            </div>
            {data.roles.length === 0 ? <StewardBootstrap /> : null}
          </section>

          <ClaimForm
            operations={data.operations}
            pending={claimMutation.isPending}
            onSubmit={(input) => claimMutation.mutate(input)}
          />

          <section className="mt-10">
            <h2 className="mb-4 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              Registered targets ({data.targets.length})
            </h2>
            {data.targets.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
                The register is empty. With an empty register, every operation refuses.
              </p>
            ) : (
              <div className="space-y-4">
                {data.targets.map((target) => (
                  <article key={target.id} className="rounded-md border border-border bg-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-medium">{target.label}</h3>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">
                          {target.kind}:{target.exactIdentifier}
                        </p>
                      </div>
                      <Standing value={target.effectiveStatus} />
                    </div>
                    <div className="mt-4">
                      <FieldRow label="Responsible">{target.responsibleParty}</FieldRow>
                      <FieldRow label="Evidence">{target.authorisationEvidence}</FieldRow>
                      <FieldRow label="Window">
                        {new Date(target.startsAt).toLocaleString()} → {new Date(target.expiresAt).toLocaleString()}
                      </FieldRow>
                      <FieldRow label="Permitted">
                        <span className="font-mono text-xs">{target.permittedOperations.join(", ") || "none"}</span>
                      </FieldRow>
                      <FieldRow label="Rate ceiling">{target.rateLimitPerHour} invocations per hour</FieldRow>
                      <FieldRow label="Claimed by">
                        <span className="font-mono text-xs">{target.claimedBy}</span>
                        {target.claimedBy === data.userId ? " (you)" : ""}
                      </FieldRow>
                      <FieldRow label="Approved by">
                        <span className="font-mono text-xs">{target.approvedBy ?? "—"}</span>
                      </FieldRow>
                    </div>

                    {target.effectiveStatus !== "revoked" ? (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                        <input
                          value={evidenceById[target.id] ?? ""}
                          onChange={(e) => setEvidenceById({ ...evidenceById, [target.id]: e.target.value })}
                          placeholder="What are you relying on? (recorded on the receipt)"
                          className="min-w-[16rem] flex-1 rounded-sm border border-input bg-background px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-ring"
                        />
                        {(["approved", "rejected", "revoked"] as const).map((decision) => (
                          <button
                            key={decision}
                            type="button"
                            disabled={decideMutation.isPending}
                            onClick={() =>
                              decideMutation.mutate({
                                targetId: target.id,
                                decision,
                                evidence: evidenceById[target.id] ?? "",
                              })
                            }
                            className="rounded-sm border border-border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors hover:bg-accent disabled:opacity-50"
                          >
                            {decision}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </AppShell>
  );
}

function ClaimForm({
  operations,
  pending,
  onSubmit,
}: {
  operations: string[];
  pending: boolean;
  onSubmit: (input: ClaimTargetInput) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  return (
    <section className="rounded-md border border-border bg-card p-5">
      <h2 className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Claim a target</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        A claim asserts that you have authorisation. It does not grant it. The target stays unreachable until a separate
        approver accepts it with recorded evidence.
      </p>
      <form
        className="mt-4 grid gap-3 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          onSubmit({
            label: String(form.get("label")),
            kind: String(form.get("kind")) as "repository",
            exactIdentifier: String(form.get("exactIdentifier")),
            responsibleParty: String(form.get("responsibleParty")),
            authorisationEvidence: String(form.get("authorisationEvidence")),
            permittedOperations: selected,
            prohibitedOperations: operations.filter((id) => !selected.includes(id)),
            expiresAt: String(form.get("expiresAt")),
            environment: String(form.get("environment")) as "synthetic",
            rateLimitPerHour: Number(form.get("rateLimitPerHour")),
          });
        }}
      >
        <Input name="label" label="Label" required />
        <Input name="exactIdentifier" label="Exact identifier" required placeholder="github.com/acme/api" />
        <Select
          name="kind"
          label="Kind"
          options={["repository", "package", "service", "hostname", "local_environment", "network_range", "account"]}
        />
        <Select
          name="environment"
          label="Environment"
          options={["synthetic", "local", "development", "staging", "production", "unknown"]}
        />
        <Input name="responsibleParty" label="Responsible party" required placeholder="owner@example.com" />
        <Input name="expiresAt" label="Authorisation expires" type="datetime-local" required />
        <Input name="rateLimitPerHour" label="Hourly ceiling" type="number" defaultValue="12" required />
        <Input
          name="authorisationEvidence"
          label="Authorisation evidence"
          required
          placeholder="Where the written authorisation lives"
        />
        <fieldset className="md:col-span-2">
          <legend className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Permitted operations
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {operations.map((id) => {
              const on = selected.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelected(on ? selected.filter((x) => x !== id) : [...selected, id])}
                  className={`rounded-sm border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                    on ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  {id}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={pending || selected.length === 0}
            className="rounded-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Record claim
          </button>
        </div>
      </form>
    </section>
  );
}

function Input(props: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const { label, ...rest } = props;
  return (
    <label className="block text-sm">
      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <input
        {...rest}
        className="mt-1 w-full rounded-sm border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
    </label>
  );
}

function Select({ name, label, options }: { name: string; label: string; options: string[] }) {
  return (
    <label className="block text-sm">
      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <select
        name={name}
        className="mt-1 w-full rounded-sm border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Becoming the first steward takes two deliberate human acts: asking for a
 * challenge, then repeating it and typing the acknowledgement in full before
 * the window closes.
 */
function StewardBootstrap() {
  const queryClient = useQueryClient();
  const requestChallenge = useServerFn(requestStewardshipChallenge);
  const confirm = useServerFn(confirmStewardship);

  const [issued, setIssued] = useState<{ phrase: string; expiresAt: string; acknowledgement: string } | null>(null);
  const [phrase, setPhrase] = useState("");
  const [acknowledgement, setAcknowledgement] = useState("");

  const challengeMutation = useMutation({
    mutationFn: () => requestChallenge(),
    onSuccess: (result) => {
      if (result.ok) {
        setIssued({ phrase: result.phrase, expiresAt: result.expiresAt, acknowledgement: result.acknowledgement });
        toast.success(`Confirmation window open for ${result.windowMinutes} minutes.`);
      } else {
        toast.error(result.reason);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const confirmMutation = useMutation({
    mutationFn: (input: ConfirmStewardshipInput) => confirm({ data: input }),
    onSuccess: (result) => {
      if (result.ok) {
        toast.success(result.reason);
        setIssued(null);
        setPhrase("");
        setAcknowledgement("");
        void queryClient.invalidateQueries({ queryKey: ["authority"] });
        void queryClient.invalidateQueries({ queryKey: ["audit"] });
      } else {
        toast.error(result.reason);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mt-4 rounded-md border border-border bg-background p-4">
      <p className="text-sm text-muted-foreground">
        If this register has no owner yet, the first steward records themselves once. It takes two separate acts: ask
        for a confirmation phrase, then repeat it back within fifteen minutes and type the acknowledgement in full. Both
        the request and the outcome are written permanently into the trail, refusals included.
      </p>

      {issued === null ? (
        <button
          type="button"
          className="mt-3 rounded-sm border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-widest hover:bg-muted disabled:opacity-50"
          disabled={challengeMutation.isPending}
          onClick={() => challengeMutation.mutate()}
        >
          Begin first steward confirmation
        </button>
      ) : (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <p className="text-sm">
            Confirmation phrase <span className="font-mono text-primary">{issued.phrase}</span>
          </p>
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Window closes {new Date(issued.expiresAt).toLocaleTimeString()}
          </p>
          <input
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder="Type the confirmation phrase"
            className="w-full rounded-sm border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            value={acknowledgement}
            onChange={(e) => setAcknowledgement(e.target.value)}
            placeholder={issued.acknowledgement}
            className="w-full rounded-sm border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={confirmMutation.isPending || phrase.trim() === "" || acknowledgement.trim() === ""}
              onClick={() => confirmMutation.mutate({ phrase, acknowledgement })}
              className="rounded-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              Confirm stewardship
            </button>
            <button
              type="button"
              onClick={() => {
                setIssued(null);
                setPhrase("");
                setAcknowledgement("");
              }}
              className="rounded-sm border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-widest hover:bg-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
