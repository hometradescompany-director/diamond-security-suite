import { createFileRoute, Link } from "@tanstack/react-router";

import { MAX_PERMITTED_SWORD_TIER } from "@/modules/tier-gate/gate";
import { OPERATIONS } from "@/modules/command-broker/operations";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Diamond Security Suite — Authority Core" },
      {
        name: "description",
        content:
          "A defensive security suite built authority-first: nothing runs without an approved target, every operation is catalogued, and every refusal is receipted.",
      },
      { property: "og:title", content: "Diamond Security Suite — Authority Core" },
      {
        property: "og:description",
        content:
          "Defensive security built authority-first: approved targets, a fixed operation catalogue, append-only receipts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <span className="font-mono text-sm font-semibold tracking-tight text-primary">
            DIAMOND<span className="text-muted-foreground">/security-suite</span>
          </span>
          <Link
            to="/auth"
            className="rounded-sm bg-primary px-4 py-2 font-mono text-[12px] uppercase tracking-wider text-primary-foreground transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-16">
        <p className="font-mono text-[11px] uppercase tracking-widest text-primary">Phase 1 — authority core</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Permission comes before capability.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
          Most security tooling starts with what it can do and adds guardrails later. This one starts with the question
          of who authorised the work, on which target, for how long, and with what evidence. Until that question has an
          answer, nothing runs.
        </p>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <Card title="Fail-closed targets">
            A target is unreachable until an approver who is not the claimant records a decision with evidence. Approvals
            expire. Revoked targets cannot be resurrected.
          </Card>
          <Card title="No free-form command">
            There are exactly {OPERATIONS.length} operations, each with a typed schema and a declared reach. There is no
            shell, and no untrusted code is executed anywhere in this phase.
          </Card>
          <Card title="Receipts that cannot be rewritten">
            Decisions, invocations and refusals are append-only — enforced by the database itself, so a privileged
            application path still cannot edit history.
          </Card>
        </div>

        <section className="mt-16 rounded-md border border-border bg-card p-6">
          <h2 className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">What this is not</h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-foreground/85">
            <li>
              <strong className="font-medium">Not network isolation.</strong> Containment here is enforced by the
              broker at the application layer. Egress-level isolation is not demonstrated and is not claimed.
            </li>
            <li>
              <strong className="font-medium">Not an offensive tool.</strong> The permanent ceiling is{" "}
              <span className="font-mono text-xs text-primary">{MAX_PERMITTED_SWORD_TIER}</span>, and a defensive control
              must out-rank any simulated technique before that technique is described at all.
            </li>
            <li>
              <strong className="font-medium">Not a scanner yet.</strong> Deeper scanning, labs, scheduling and runtime
              expansion remain deliberately unimplemented and are recorded as typed absences rather than quietly
              omitted.
            </li>
          </ul>
        </section>

        <p className="mt-12 text-sm text-muted-foreground">
          Lineage: bounded Diamond modules imported from the Atlas project at commit{" "}
          <span className="font-mono text-xs">5a1c032e</span>, all 51 file hashes verified. Import is not promotion.
        </p>
      </main>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="rounded-md border border-border bg-card p-5">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</p>
    </article>
  );
}
