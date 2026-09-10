# Diamond Security Suite

Repository slug: `diamond-security-suite`

A defensive security suite built authority-first. Phase 1 is the **authority core**:
the part that decides whether anything is allowed to happen at all. Scanners, labs
and scheduling come later, and until they do their absence is recorded rather than
implied.

## The one rule everything else hangs from

Nothing is touched unless it is in the register with the standing `accepted`,
inside its authorisation window, for an operation on its permitted list.

A **claim** records who asked. An **approval** records who agreed. They are
separate acts, and by default they may not be the same person. Self-approval is
possible only where an owner has explicitly recorded a single-owner bootstrap
policy, and every use of it is marked on the receipt as bootstrap-assisted.

## What Phase 1 contains

| Area | State |
| --- | --- |
| Fail-closed authorised targets, expiry, revocation | implemented |
| Separation of claimant and approver, evidenced decisions | implemented |
| Fixed command broker — four catalogued operations | implemented |
| Append-only audit, receipts, invocation log | implemented, database-enforced |
| Typed absences instead of silent gaps | implemented |
| Tier gate: shield must out-rank sword | implemented |
| Public advisory lookup (OSV.dev, read-only) | implemented, replaceable adapter |
| Deeper scanners, simulation labs, scheduling, runtime expansion | **not implemented** |

## The operation catalogue

There is no shell and no free-form command anywhere in the system. Only these exist:

- `inventory.dependencies` — parses an operator-supplied manifest. Reads nothing else.
- `advisory.lookup` — read-only query against a public advisory source.
- `signature.scan_text` — matches operator-supplied text against inert, non-executing indicators.
- `posture.record_observation` — records a human-supplied observation with declared confidence.

Each has a typed parameter schema, a declared reach, a rate ceiling per target, and
a hard output bound. Refusal happens before any work begins, and the refusal is recorded.

## What is deliberately not claimed

- **Containment is application-level.** The broker enforces it. Network-level egress
  isolation is not demonstrated and is not claimed. No untrusted executable code runs
  in this process.
- **This is not an offensive tool.** The permanent ceiling is `simulated_technique`,
  and a defensive control must out-rank a technique before that technique is described.
- **Advisory silence is not safety.** If the advisory source is unreachable, that is
  recorded as a typed absence, never as "no vulnerabilities found".

## Lineage

The bounded Diamond modules were imported from the Atlas project at commit
`5a1c032e815b9a461cea79d0148fc37d863e2ad0`, captured 2026-09-10, with all 51
manifest file hashes verified on arrival. Import is not promotion:
`seed.diamond-bounded-interface` remains established and
`seed.diamond-runtime-expansion` remains deferred with no runtime authority.

## Documentation

- [Constitutional boundary](docs/constitutional-boundary.md)
- [Authorisation model](docs/authorisation-model.md)
- [Containment specification](docs/containment.md)
- [Tier doctrine](docs/tier-doctrine.md)
- [Threat model](docs/threat-model.md)
- [Emergency stop](docs/emergency-stop.md)
- [Contribution rules](CONTRIBUTING.md)

## Development

```bash
bun install
bun run dev
bunx vitest run     # 120 invariant tests
npx tsgo --noEmit
```
