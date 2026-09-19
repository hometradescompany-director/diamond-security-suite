# Security intelligence mesh

Diamond connects to external security intelligence as **read-only evidence providers**.
These services do not enlarge testing authority and do not receive arbitrary target
traffic or uploaded target data.

## Connected providers

| Provider | Purpose | Authentication | Target traffic |
| --- | --- | --- | --- |
| OSV.dev | package/version vulnerability advisories | none | none |
| GitHub Advisory Database | advisory and CVE corroboration | optional token | none |
| FIRST EPSS | estimated exploitation likelihood for CVEs | none | none |
| CISA KEV | evidence that a CVE is known to be exploited | none | none |
| NIST NVD | CVE description and CVSS metadata | optional API key | none |

Each provider has a fixed HTTPS origin and allowed path prefix in
`src/modules/intelligence/service-registry.ts`. Runtime callers cannot supply an
arbitrary provider URL.

## Failure semantics

Provider failure is never interpreted as safety.

- timeout → typed unavailability
- rate limit → typed unavailability
- malformed response → typed unavailability
- provider error → typed unavailability
- no record for a CVE → explicit null result

The `enrichCve` fan-out keeps each provider's result independent so disagreement,
absence, or outage stays visible instead of being collapsed.

## Secrets

No provider credential is committed to the repository.

- `GITHUB_TOKEN` is optional and only used to increase authenticated access to the
  GitHub Advisory API.
- `NVD_API_KEY` is optional and only used for NVD API access.

Missing credentials do not expand privileges and should not prevent public
read-only providers from operating where anonymous access is supported.

## Boundary

This mesh is Shield-side intelligence. It can improve prioritisation and evidence,
but it cannot:

- authorise a target
- widen target scope
- execute a payload
- establish persistence
- modify a target
- suppress Diamond's audit trail
- turn an external service's claim into certainty

Provider output remains evidence with provenance, not authority.
