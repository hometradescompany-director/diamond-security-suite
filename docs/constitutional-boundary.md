# Constitutional boundary

These statements are not implementation notes. They are the boundary the
implementation exists to serve. A change that violates one of them is not a
feature request; it is a different project.

## 1. Permission precedes capability

No capability may be reachable before an authorisation exists for the specific
target it would touch. Default state is refusal. An empty register means every
operation refuses.

## 2. Asking is not agreeing

The person who claims a target and the person who approves it are separate roles.
The only exception is an explicitly recorded single-owner bootstrap policy, and
every decision made under it is permanently marked as bootstrap-assisted.

## 3. History is append-only

Decisions, refusals, invocations and receipts can be added and never changed.
This is enforced by database triggers, not only by application code, so a
privileged application path cannot quietly rewrite the record.

## 4. Absence is stated, never implied

Where the system does not know something, it records a typed absence with a
reason. An unreachable advisory feed is recorded as unreachable. It is never
rendered as a clean result.

## 5. Defence out-ranks simulation

No adversarial technique may be described or simulated at a tier above the
defensive control that answers it. The permanent ceiling is
`simulated_technique`. There is no configuration that raises it.

## 6. The catalogue is closed

Operations are fixed in code with typed schemas. There is no shell, no free-form
command, no dynamic operation registration and no execution of untrusted code.

## 7. Import is not promotion

Material carried in from another project keeps the standing it arrived with.
Copying a deferred seed into a new repository does not authorise it.

## 8. Claims match evidence

The system may only claim what it demonstrates. Application-level containment is
described as application-level containment, never as isolation.
