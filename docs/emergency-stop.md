# Emergency stop

## What it does

When the emergency stop is engaged, the broker refuses every operation at
admission, before any work begins. It does not matter that a target is accepted,
inside its window, and requesting a permitted operation — the refusal happens
first and is recorded with the code `emergency_stop_engaged`.

## What it does not do

It does not reach into work already in flight, and it does not revoke anything.
It is a gate on new admissions, and it should be described that way. Stopping
requires no approval; engaging a stop is always allowed.

## Releasing it

Releasing the stop is a decision, and decisions leave receipts. The release is
recorded with the actor and the stated reason, so the window during which the
system was stopped is legible afterwards.

## Relationship to revocation

Use the emergency stop when the concern is the system. Use revocation when the
concern is one target. A revoked target is terminal and cannot be resurrected;
the stop is reversible by design.
