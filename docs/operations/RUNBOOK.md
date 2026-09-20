# Diamond operational runbook

## Severity
- SEV-1: authorization bypass, target-scope escape, secret exposure, destructive action, or material evidence corruption.
- SEV-2: major defensive workflow unavailable or evidence pipeline materially degraded.
- SEV-3: bounded degradation with safe fallback.

## First response
1. Freeze the affected capability if authority or scope is uncertain.
2. Preserve approval, target, run, evidence, and provider receipts.
3. Separate scanner/provider outage from a clean security result.
4. Roll back to the last known-good release when containment is safer than live repair.
5. Re-run retained verification before declaring recovery.

No incident response step authorizes offensive action against a target.

Until a formal on-call rotation exists, repository ownership is the escalation path.
