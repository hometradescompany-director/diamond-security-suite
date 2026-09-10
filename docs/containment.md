# Containment specification

## What Phase 1 provides

**Broker-enforced application containment.** Every operation passes through a
single admission point before any work begins. The broker checks, in order:

1. the operation exists in the fixed catalogue
2. the target exists, is `accepted`, and is inside its window
3. the operation is on that target's permitted list
4. the supplied parameters satisfy the operation's typed schema
5. the target's hourly rate ceiling has not been reached
6. the emergency stop is not engaged

Output is truncated to a hard byte bound so a remote response cannot flood the
record. Each admission decision, accepted or refused, is recorded.

## What Phase 1 does NOT provide

- **Not network-level egress isolation.** Nothing here demonstrates that a
  process cannot reach the network by another path. The only network-reaching
  operation is a read-only advisory lookup, and that property is enforced by the
  closed catalogue, not by a sandbox.
- **Not OS-level process isolation.** There is no seccomp profile, no container
  boundary, no namespace separation asserted by this phase.
- **Not untrusted code execution of any kind.** No operation executes
  operator-supplied code, spawns a process, or opens a shell. Inert signature
  matching is string comparison against non-executing indicators such as the
  EICAR test string.

## Why the distinction is stated this plainly

A tool that says "contained" and means "we check a list in application code" has
told the operator something false at exactly the moment it matters. Any later
phase that adds real isolation must add the evidence for it in the same change,
and this document must move from claim to demonstration before the wording
changes.
