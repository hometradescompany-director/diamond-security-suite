# Diamond service-level objectives

Status: **targets only** until measured in production.

When operated as a live service, measure:
- broker/API availability;
- defensive job completion/error rate;
- approval validation failures;
- evidence ingestion and provenance durability;
- provider availability by source;
- remediation/retest queue age;
- p95/p99 latency for operator workflows.

Provider unavailability is a separate state and must never be counted as a clean result. Adopt numerical targets only after representative telemetry exists.
