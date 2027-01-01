# Diamond historical trust — Wayback Witness v1

## Purpose and ancestry

Use an independent historical archive as a temporal reference, not as an authority
over present truth. The Internet Archive [Wayback Availability API](https://archive.org/help/wayback_api.php)
reports its closest accessible capture for a requested URL/time; a missing result
does not establish that the page never existed. This adapter deliberately imports
that metadata, rather than interpreting a page or issuing a finding.

This is an additive local slice of Diamond Security Suite at parent
`0e5d70723dee19c031b0b7cc40ca7fdd3ce30ccd`. The inherited Atlas bounded-interface
lineage (`5a1c032e815b9a461cea79d0148fc37d863e2ad0`) remains unchanged. The deferred
runtime expansion seed, authority, tier ceiling, and existing four operations
retain their standing. This adds a separately approved, fifth offline import
operation; it does not activate the deferred seed.

## User path

In a local development instance, an operator must first have an accepted
service target whose exact identifier is a canonical HTTP(S) public site root
including its trailing slash (e.g. `https://example.com/` in synthetic tests).
A separate approval must explicitly permit `history.wayback_import` within
the existing window and rate budget. No target is created by importing evidence.

In Operations, select the authorised target and the Wayback historical anchor
operation. Supply a full requested UTC timestamp (YYYYMMDDhhmmss) and the
Availability API JSON the operator is authorised to retain. The operation is
offline: no network request to Wayback, no request to the original host, no
archived HTML or scripts, no crawling, no historical certificate or identity
investigation, no private mailbox or account access.

The existing Audit screen projects the latest 50 Wayback import receipts in
requested-time order. A record retains three clocks:

- requested time — what the operator was looking for;
- capture time — what the supplied archive metadata reports, including signed
  difference from the requested time;
- observation time — when Diamond recorded the declaration.

An empty result becomes `status-unknown`, never `never-existed`. A malformed
or contradictory record is refused. Imports are not vulnerability findings.
They do not resolve factual disputes, confer permission, verify the page or
prove that the provider actually returned the supplied bytes.

## Receipt contract: DiamondHistoricalWitness/v1

The durable import receipt uses the existing append-only `receipts` table and
`content_hash` field. It records opaque local actor/target references, exact
public root, three clocks, source, acquisition standing, typed outcome, and
SHA-256 over the originally supplied JSON. The raw JSON is not persisted; the
operator retains it separately if required for reconstruction. The normalized
payload is hashed in canonical key order for JSONB roundtrip verification.
The audit projection holds incompatible or digest-mismatched receipts visible
as `integrity-unconfirmed`. A digest is not a provider signature or a truth
verdict. The existing authenticated receipt write policies are not changed;
the hash is not protection against an actor able to replace both data and digest.

Scope validation is syntactic, not evidence of public DNS reachability or
ownership. Target URLs permit only roots, not paths, query strings, credentials,
IP literals or internal-name suffixes. A replay pointer must name exactly the
same canonical URL and capture timestamp at the fixed Wayback host. No pointer
is followed. Only allowlisted metadata and hashes enter the receipt. Do not
supply sensitive or nonpublic information to this shared receipt register.

The server path returns success only after acknowledging the import receipt,
invocation and audit inserts. Existing client writes are not transactional:
partial/unconfirmed acknowledgements are explicit and require readback before
retrying. No live database persistence is claimed by the fixture tests.
The pure broker's existing emergency-stop gate remains; the existing hosted
handler passes a false stop flag and has not been commissioned against a
persistent stop state. Do not describe this as a verified live emergency stop.
Rate enforcement inherits the existing application's non-atomic count gate.
No production schema or policy change is part of this slice.

## Scope and promotion

- Provider transport, account identity, historical page content and live Atlas
  canonical Witness transport are all **unverified**.
- No live Wayback request, archive body, credentials, paid model, build credit,
  or provider-specific database was used in local testing.
- A future online adapter requires explicit target authorisation, fixed
  provider metadata-only egress, timeout and size limits, refusal receipt,
  independently observed acquisition standing, and verified persistence.
- The local receipt is Diamond evidence; Atlas retains canonical event and
  relationship ownership. Any later federation must pass the existing versioned
  authority and event seam, not write directly to Atlas history.

Rollback: abandon the isolated PR, or revert its additive commit after review.
Previously recorded receipts remain append-only and must not be erased.
