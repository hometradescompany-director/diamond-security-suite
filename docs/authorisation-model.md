# Authorisation model

## Target lifecycle

```text
  (nothing)
      │  claim: identity, evidence, window, permitted operations, rate ceiling
      ▼
   claimed ──────── reject ────────► unknown  (may be claimed again)
      │
      │ approve (separate approver + evidence)
      ▼
   accepted ─── window elapses ───► expired   (terminal until re-claimed)
      │
      │ revoke
      ▼
   revoked   (terminal — a revoked target cannot be resurrected)
```

`accepted` is not a stored fact alone; it is recomputed at read time against the
window, so an expired approval is never treated as live even if the stored row
still says `accepted`.

## A claim carries

- an exact identifier — no wildcards, no ranges implied from a hostname
- the kind of thing it is, and the environment it lives in
- a responsible party
- written authorisation evidence
- an explicit expiry
- the permitted operations, with everything else recorded as prohibited
- an hourly invocation ceiling

## An approval requires all of

1. The approver holds the `security_approver` or `owner` role. Being signed in is not being an approver.
2. The approver is not the claimant — unless the single-owner bootstrap policy is recorded as active, in which case the receipt is marked bootstrap-assisted.
3. Approval evidence of substance is supplied, and it is written onto the receipt.
4. The authorisation window has not already elapsed.

Every approval, rejection, revocation, expiry and refused approval emits an
append-only receipt. Refusals are recorded as carefully as successes; a refusal
that leaves no trace is a missing audit record.

## Roles

Roles live in their own table, never on a profile row, and are read through a
`security definer` helper so policies cannot recurse. Holding an account grants
nothing beyond the ability to claim.

| Role | May |
| --- | --- |
| `owner` | approve, reject, revoke, record the bootstrap policy |
| `security_approver` | approve, reject, revoke |
| `operator` | claim targets and invoke permitted operations |
| `auditor` | read the register and the trail |

## Reviewed database-helper warnings

Three privileged database helpers are deliberately callable by signed-in users,
and the linter flags all three. Each is guarded internally and each was kept on
purpose:

- `has_role` — read-only; the access rules themselves depend on it.
- `can_approve` — read-only; same reason.
- `claim_initial_owner` — write, but it refuses the moment any owner exists, and
  it records its own use in the append-only trail.

None of them accepts a caller-supplied identity; each acts only on the signed-in
user. Revoking them would break the access rules they serve.
