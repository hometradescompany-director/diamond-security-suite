# Diamond release policy

Status: operating policy, not a release.

A release may be cut from green `main` only after:
- retained verification passes;
- tests, typecheck and production build pass;
- containment and migration checks pass;
- security-intelligence/provider unavailability is not misreported as clean;
- changes to approval, evidence, target scope, or remediation semantics are documented.

Use semantic version tags and record source SHA, verification run links, known limitations, migration/config requirements, and rollback target.

A merge is not automatically a release.
