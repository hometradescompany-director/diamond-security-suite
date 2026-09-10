# Diamond Security Suite — Foundational Build (Phase 1: Authority Core)

Diamond is a **defensive** security suite. Its adversarial side exists only as non-deployable, abstract or inert fixtures inside a disposable simulation boundary. Nothing in this build sends attack traffic anywhere.

This project is currently an empty starter — no Diamond source is present yet. The plan builds the authority core first and leaves a verified import slot for the Diamond material you will paste.

## What Phase 1 delivers

**Deep and fully tested (the authority core):**

- Authorised target register with fail-closed states
- Constrained command broker (fixed operation registry, no free-form commands)
- Containment boundary and receipts
- Findings, evidence and typed absence
- Sword/shield capability tiers and the tier gate
- Append-only audit and receipts
- Federation declaration to Atlas (contract + projection only)

**Declared but not implemented** (each records an explicit "not implemented" standing rather than a fake screen): dependency intelligence, malware-indicator engine, remediation planner, sword and shield laboratories beyond their record models, daily intelligence beyond its scheduler interface and manual runner.

## Constitutional rules encoded in the system

- The strongest retained shield must stay one full tier ahead of the strongest retained simulated sword.
- `acceptedShieldTier >= strongestRetainedSwordTier + 1`, or the cycle is quarantined as `deferred_defensive_gap`.
- No live interaction without a presently accepted, unexpired authorisation record. Unknown, claimed, pending, expired, contradictory, revoked, unmatched or provenance-lost all fail closed.
- Hostnames supplied by a user never imply ownership.
- Absence is always typed: never existed, cannot be located, deliberately deleted, superseded, corrupted, rejected, provenance lost, unknown.
- Copying a record never promotes its standing.

## Lineage and import

Lineage recorded as: Atlas Diamond → seed.diamond-bounded-interface → Diamond Security Suite.

- `seed.diamond-bounded-interface` — standing `established`, receipt `PROM-DIAMOND-IFACE-2026-09-09`, source path `src/modules/diamond/`.
- `seed.diamond-runtime-expansion` — standing `deferred`, authority `no_runtime`. An invariant test asserts it stays deferred no matter what code lands here.

Until you paste the Diamond source, the import record carries typed absences for source commit, snapshot and content hashes. Nothing is fabricated. When you supply the material, it is imported as a separate step with its original standing preserved and an import event recorded.

## Backend

Lovable Cloud is enabled for persistence. Tables (all with row-level security and explicit grants):

- `authorised_targets`, `asset_identities`, `asset_authorisations`
- `capability_tiers`, `tier_comparisons`
- `simulation_proposals`, `simulation_environments`, `sword_artifacts`, `shield_controls`
- `security_findings`, `evidence_records`, `typed_absences`
- `containment_receipts`, `scan_receipts`, `simulation_receipts`, `federation_receipts`
- `audit_events` — append-only: insert-only grants, no update or delete policy
- `provenance_records`, `import_events`, `diamond_releases`
- `advisory_retrievals` — retrieval receipts for the live advisory feed

Signing in is required for every register write; audit rows capture actor, time and decision.

## Live advisory feed

Dependency and vulnerability intelligence reads a public read-only advisory database (OSV.dev) through a replaceable adapter, called server-side, with a retrieval receipt (source, URL, time, response hash) stored for every fetch. This is read-only lookup by package name and version — it never touches anyone's infrastructure. If the feed is unreachable, the run records typed unavailability rather than an empty success.

## Command broker operations (Phase 1 registry)

Local file hashing, archive metadata inspection without execution, dependency manifest and lockfile parsing, SBOM generation, EICAR-style signature matching, suspicious filename and extension heuristics, DNS resolution and TLS/security-header inspection for authorised targets only. Every call is parameter-validated, target-bound, allowlist-checked, rate-limited, timeout-bounded, output-capped, cancellable, audited, and denied by default. No operation accepts a command string.

## Screens

Overview (tier gap, authorised assets, active findings, quarantined simulations, recent receipts, daily-intelligence status), Assets, Findings, Simulation Forge, Shield Laboratory, Daily Intelligence, Audit. Calm, dense, legible security-operations design — dark slate surfaces, restrained accent, monospace for hashes and receipts. No neon hacker aesthetic.

## Tests

Invariant tests proving: unknown targets cannot be scanned; claimed ownership is insufficient; expired and revoked authorisation fail closed; arbitrary shell strings cannot enter the broker; public-target load testing is impossible; simulations cannot reach production credentials; offensive fixtures cannot be exported as deployable artifacts; deferred runtime-expansion stays deferred; imported standing is preserved; observation is distinguished from proof; plans do not become implemented state; shield must exceed sword by one tier; equal-tier cycles quarantine; failed cycles retain evidence; receipts are append-only; projections cannot become authoritative; scheduler failure cannot mark a daily scan complete.

Vitest is added for this. The suite, a typecheck and a production build all run before the completion report.

## Technical notes

- TanStack Start; modules under `src/modules/<name>/` each owning types, logic and tests; contracts under `src/contracts/`; fixtures under `fixtures/`; docs under `docs/`.
- All privileged work runs in server functions; the broker never exposes shell access to the client.
- Containment in Phase 1 is a process-level boundary: no secret access, no outbound network beyond the allowlist, bounded time and output, deterministic cleanup, verified post-run. Container-level isolation is recorded as a known limitation, not claimed.
- Scheduler: interface, job definition and manual runner only. The recurring job is explicitly marked not live.

## Documentation

README (states plainly that Diamond is defensive), constitutional boundary, threat model, authorisation model, simulation safety policy, tier doctrine, containment specification, provenance and import record, Atlas federation contract, daily intelligence design, emergency-stop procedure, contribution rules for security-sensitive code.

## Completion report

At the end you get: preserved lineage, modules created, real versus mocked capabilities, authorisation and containment controls, tier-gate behaviour, scheduler status, federation status, test/typecheck/build results, unresolved typed absences, security limitations, anything blocking publication, and anything needing your explicit approval before activation — each backed by the actual run output, not by the existence of files.

## Not in Phase 1

Deep dependency intelligence, malware-indicator engine beyond fixtures, remediation planning, full sword/shield laboratory workflows, live scheduled runs, container-grade isolation. These are declared with explicit non-implemented standing and picked up next.
