# Threat model

The interesting threats to a security tool are the ones where the tool itself is
the weapon or the alibi.

## T1 — The tool is used against something its operator does not own

*Mitigation:* fail-closed register, exact identifiers, no wildcards, expiry on
every authorisation, separation of claimant and approver, evidence recorded on
the decision.
*Residual:* a determined operator can supply false evidence. The system records
who claimed, who approved, and what they relied on, so the falsehood is attributable.

## T2 — History is rewritten to hide what happened

*Mitigation:* append-only tables with database triggers rejecting UPDATE and
DELETE, verified by direct mutation tests run as the privileged role.
*Residual:* someone with raw database ownership can drop the triggers. That act
is itself visible in migration history.

## T3 — Approval theatre: one person plays both parts

*Mitigation:* approver identity must differ from claimant identity; the only
exception is an explicitly recorded single-owner bootstrap policy, and every
decision made under it is permanently marked.
*Residual:* two colluding accounts. Out of scope for a technical control.

## T4 — Capability creep through a generic escape hatch

*Mitigation:* fixed operation catalogue in code, typed schemas, no shell, no
dynamic registration, no untrusted code execution. Adding an operation is a code
change that is reviewed.

## T5 — Silence read as safety

*Mitigation:* typed absences. An unreachable advisory source produces a recorded
absence with a reason, never an empty clean result.

## T6 — The tool becomes an offensive capability

*Mitigation:* permanent `simulated_technique` ceiling, shield-out-ranks-sword
gate, quarantine of unanswered techniques.

## T7 — Overclaiming containment

*Mitigation:* the containment document states application-level enforcement
explicitly and refuses the words isolation or sandbox until evidence exists.

## Out of scope for Phase 1

Authenticated testing against third-party systems, autonomous scheduling,
malware sample handling, live exploitation of any kind. These are recorded as
deferred, not merely unbuilt.
