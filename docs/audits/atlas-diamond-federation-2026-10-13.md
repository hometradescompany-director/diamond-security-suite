# Atlas ↔ Diamond federation verification (2026-10-13)

## Evidence reviewed
- Diamond README and `docs/atlas-federation.md` on main.
- Atlas README and `docs/integration/diamond-state-reconciliation-2026-09-10.md` on main.

## Verified
- Diamond declares a local `AtlasDiamondHandoff/v1` review contract.
- An Atlas handoff cannot register or approve a Diamond target by itself.
- Diamond retains local accepted-target, operation catalogue and broker gates.
- Atlas and Diamond have separate ownership and versioning boundaries.

## Not verified / known absent
- Authenticated network transport between deployed Atlas and Diamond: **explicitly absent**.
- Live bidirectional delivery of authorisations, findings, refusals or receipts: **not demonstrated**.
- Atlas-side production consumer/producer integration, credential lifecycle, replay safety and runtime monitoring: **not demonstrated**.
- Cross-repository integration tests and deployment smoke test: **not demonstrated**.

**Conclusion:** documentary and local contract wiring exists; complete operational wiring cannot be claimed. Do not enable any runtime expansion or silently introduce a network bridge.

## Proposed gated stages
1. Compare source-level schemas and tests in both repos; produce compatibility matrix, negative tests, and version negotiation rules.
2. Add read-only contract fixture tests on both sides, including malformed refs, expiry, revocation, replay, unknown operations and conflicting target identity.
3. Design authenticated transport separately with explicit approval, service identity, minimal scopes, secret rotation, idempotent outbox/inbox, receipt verification and telemetry.
4. Implement only in independently reviewed PRs; keep transport disabled by default until deployment configuration and live smoke tests are authorised.
5. Record rollback, denial evidence, residual risk and observed outcomes in Atlas without granting Diamond canonical-history write privileges.

## Agent work packets
- **Diamond security agent:** threat model broker, register, schema validation, dependency/CI supply chain; produce small PRs with tests.
- **Atlas federation agent:** inspect Atlas producer/receiver and constitutional authority mapping; propose read-only contract tests without changing seed standing.
- **Integration reviewer:** reconcile both sides' fixtures and negative cases; report independently whether live wiring exists.

No automatic merges, no credentials in fixtures, no unauthorised target testing.
