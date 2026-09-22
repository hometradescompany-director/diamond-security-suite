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
      <header className="border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-md border border-primary/35 bg-primary/5 font-mono text-[10px] font-bold tracking-[0.18em] text-primary">D</span>
            <span className="font-mono text-sm font-semibold tracking-tight text-primary">
              DIAMOND<span className="text-muted-foreground">/security-suite</span>
            </span>
          </div>
          <Link
            to="/auth"
            className="rounded-sm bg-primary px-4 py-2 font-mono text-[12px] uppercase tracking-wider text-primary-foreground transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <div className="grid gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-primary">Phase 1 · authority core</p>
            <h1 className="mt-4 max-w-3xl text-5xl font-semibold leading-[0.98] tracking-[-0.04em] sm:text-6xl">
              Permission comes <span className="text-primary">before</span> capability.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground">
          Most security tooling starts with what it can do and adds guardrails later. This one starts with the question
          of who authorised the work, on which target, for how long, and with what evidence. Until that question has an
          answer, nothing runs.
            </p>
            <div className="mt-7 flex flex-wrap gap-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <span className="rounded-full border border-border px-3 py-2">shield &gt; sword</span>
              <span className="rounded-full border border-border px-3 py-2">{OPERATIONS.length} typed operations</span>
              <span className="rounded-full border border-border px-3 py-2">append-only receipts</span>
            </div>
          </div>

          <AuthorityDiagram />
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-3">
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

        <section className="mt-16 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-xl border border-border bg-card p-6">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Authority sequence</p>
            <div className="mt-6 space-y-3">
              {["claim", "independent approval", "bounded operation", "immutable receipt"].map((step, index) => (
                <div key={step} className="flex items-center gap-3 rounded-lg border border-border/70 bg-background/40 p-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-primary/30 font-mono text-[10px] text-primary">{String(index + 1).padStart(2, "0")}</span>
                  <span className="text-sm capitalize text-foreground/90">{step}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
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
          </div>
        </section>

        <p className="mt-12 border-t border-border/70 pt-8 text-sm text-muted-foreground">
          Lineage: bounded Diamond modules imported from the Atlas project at commit{" "}
          <span className="font-mono text-xs">5a1c032e</span>, all 51 file hashes verified. Import is not promotion.
        </p>
      </main>
    </div>
  );
}

function AuthorityDiagram() {
  return (
    <div className="relative min-h-[360px] overflow-hidden rounded-2xl border border-border bg-card p-6">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_42%)]" />
      <div className="relative flex h-full min-h-[308px] items-center justify-center">
        <div className="absolute h-64 w-64 rounded-full border border-primary/15" />
        <div className="absolute h-48 w-48 rounded-full border border-dashed border-primary/20" />
        <div className="relative z-10 grid h-32 w-32 place-items-center rounded-2xl border border-primary/35 bg-background/90 text-center shadow-2xl shadow-black/30">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Authority</div>
            <div className="mt-2 text-sm font-medium">must resolve first</div>
          </div>
        </div>
        <Node className="left-6 top-7" label="target" standing="approved" />
        <Node className="right-5 top-16" label="operation" standing="typed" />
        <Node className="bottom-8 left-10" label="receipt" standing="append-only" />
        <Node className="bottom-6 right-8" label="refusal" standing="receipted" />
      </div>
    </div>
  );
}

function Node({ className, label, standing }: { className: string; label: string; standing: string }) {
  return (
    <div className={`absolute ${className} rounded-lg border border-border bg-background/90 px-3 py-2 shadow-lg shadow-black/20`}>
      <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 text-xs text-foreground">{standing}</div>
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
