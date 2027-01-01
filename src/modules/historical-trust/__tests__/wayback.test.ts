import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  createHistoricalWitness,
  MAX_WAYBACK_METADATA_BYTES,
  projectHistoricalTimeline,
  publicSiteRoot,
  verifyHistoricalWitnessIntegrity,
  waybackTargetAllowed,
  waybackTimestamp,
} from "../wayback";

const requestedTimestamp = "20200101000000";
const targetUrl = "https://example.com/";
const base = {
  targetRef: "fixture-target",
  targetKind: "service",
  targetIdentifier: targetUrl,
  recordedBy: "fixture-actor",
  observedAt: new Date("2027-01-01T04:00:00Z"),
  requestedTimestamp,
};
function response(timestamp = "20200101000100", replay?: string) {
  return JSON.stringify({
    url: targetUrl,
    timestamp: requestedTimestamp,
    archived_snapshots: {
      closest: {
        available: true,
        timestamp,
        status: "200",
        url: replay ?? `http://web.archive.org/web/${timestamp}/${targetUrl}`,
      },
    },
  });
}
function capture(metadataJson = response(), overrides: Partial<typeof base> = {}) {
  return createHistoricalWitness({ ...base, ...overrides, metadataJson });
}
function row(ref: string, envelope: Awaited<ReturnType<typeof capture>>) {
  return {
    receipt_ref: ref,
    receipt_kind: "import",
    content_hash: envelope.contentHash,
    detail: envelope.witness,
  };
}

describe("Wayback historical Witness, offline only", () => {
  it("retains three distinct times and a signed-direction offset", async () => {
    const { witness, contentHash } = await capture();
    assert.equal(witness.requestedAt, "2020-01-01T00:00:00.000Z");
    assert.equal(witness.observedAt, "2027-01-01T04:00:00.000Z");
    assert.equal(witness.result.present, true);
    if (!witness.result.present) assert.fail("missing fixture anchor");
    assert.equal(witness.result.value.capturedAt, "2020-01-01T00:01:00.000Z");
    assert.equal(witness.result.value.relativeToRequested, "later");
    assert.equal(witness.result.value.offsetSeconds, 60);
    assert.equal(witness.result.confidence, "declared");
    assert.equal(witness.grantsAuthority, false);
    assert.equal(witness.verifiesPageContent, false);
    assert.equal(witness.transportStanding, "not_independently_retrieved");
    assert.match(witness.sourceResponseSha256, /^[a-f0-9]{64}$/);
    assert.match(contentHash, /^[a-f0-9]{64}$/);
  });

  it("records earlier and exact captures without confusing the requested date", async () => {
    const earlier = await capture(response("20191231235900"));
    const exact = await capture(response(requestedTimestamp));
    assert(earlier.witness.result.present && exact.witness.result.present);
    assert.equal(earlier.witness.result.value.relativeToRequested, "earlier");
    assert.equal(earlier.witness.result.value.offsetSeconds, -60);
    assert.equal(exact.witness.result.value.relativeToRequested, "exact");
  });

  it("preserves empty or unavailable results as status-unknown, never nonexistence", async () => {
    for (const value of [{}, { closest: { available: false } }]) {
      const { witness } = await capture(JSON.stringify({ archived_snapshots: value }));
      assert.equal(witness.result.present, false);
      if (witness.result.present) assert.fail("unexpected positive assertion");
      assert.equal(witness.result.kind, "status-unknown");
    }
  });

  it("requires a canonical exact registered service root", async () => {
    assert.equal(publicSiteRoot(targetUrl), targetUrl);
    assert(waybackTargetAllowed("service", targetUrl));
    assert(!waybackTargetAllowed("hostname", targetUrl));
    assert(!waybackTargetAllowed("service", "https://example.com"));
    for (const url of [
      "https://127.0.0.1/", "https://[::1]/", "http://host.local/",
      "http://localhost/", "https://a.example.com/path", "https://example.com/?secret=1",
      "https://example.com/#fragment", "https://a:b@example.com/", "https://example.com:443/",
      "https://example.com\\@other.example/", "file:///tmp/", "https://*.example.com/",
    ]) {
      assert.equal(publicSiteRoot(url), null, url);
      await assert.rejects(capture(response(), { targetIdentifier: url }));
    }
  });

  it("rejects impossible or future timestamps", async () => {
    assert.equal(waybackTimestamp("20200229000000"), "2020-02-29T00:00:00.000Z");
    for (const stamp of ["20200230000000", "20200101240000", "20200101000060", "20200101", "not-a-time"])
      assert.equal(waybackTimestamp(stamp), null);
    await assert.rejects(capture(response("20280101000000")));
    await assert.rejects(capture(response(), { requestedTimestamp: "20280101000000" }));
  });

  it("refuses host spoofing, mismatched target, replay time, scheme, and query", async () => {
    for (const url of [
      "https://web.archive.org.evil.example/web/20200101000100/https://example.com/",
      "https://web.archive.org/web/20200101000100/https://other.example/",
      "https://web.archive.org/web/20200101000200/https://example.com/",
      "https://web.archive.org/web/20200101000100/http://example.com/",
      "https://web.archive.org/web/20200101000100/https://example.com/?secret=1",
      "https://web.archive.org/web/20200101000100/https://example.com/subpath",
    ]) await assert.rejects(capture(response("20200101000100", url)));
  });

  it("refuses contradictory API echoes", async () => {
    const payload = JSON.parse(response());
    payload.url = "https://other.example/";
    await assert.rejects(capture(JSON.stringify(payload)));
    payload.url = targetUrl;
    payload.timestamp = "20190101000000";
    await assert.rejects(capture(JSON.stringify(payload)));
  });

  it("distinguishes malformed evidence from an archive absence", async () => {
    for (const raw of ["not json", "null", "{}", "[]", '{"archived_snapshots":null}',
      '{"archived_snapshots":{"closest":{}}}',
      '{"archived_snapshots":{"closest":{"available":true}}}']) {
      await assert.rejects(capture(raw));
    }
  });

  it("limits metadata bytes and retains only allowlisted fields and hashes", async () => {
    await assert.rejects(capture("å".repeat(MAX_WAYBACK_METADATA_BYTES)));
    const text = response().replace('"archived_snapshots"', '"untrusted":"SYNTHETIC_PRIVATE_MARKER","archived_snapshots"');
    const result = await capture(text);
    assert(!JSON.stringify(result).includes("SYNTHETIC_PRIVATE_MARKER"));
    const original = await capture();
    assert.notEqual(result.witness.sourceResponseSha256, original.witness.sourceResponseSha256);
  });

  it("hashes deterministically, survives property-order changes, catches tampering", async () => {
    const a = await capture(), b = await capture();
    assert.deepEqual(a, b);
    const reordered = Object.fromEntries(Object.entries(a.witness).reverse());
    assert(await verifyHistoricalWitnessIntegrity(reordered, a.contentHash));
    assert(!await verifyHistoricalWitnessIntegrity({ ...a.witness, grantsAuthority: true }, a.contentHash));
    assert(!await verifyHistoricalWitnessIntegrity(a.witness, "bad"));
  });

  it("projects positive and absent receipt rows, holding hash failures visible", async () => {
    const found = await capture();
    const missing = await capture('{"archived_snapshots":{}}', { requestedTimestamp: "20100101000000" });
    const tampered = { ...row("WAYBACK-tampered", found), detail: { ...found.witness, grantsAuthority: true } };
    const timeline = await projectHistoricalTimeline([
      row("WAYBACK-found", found), row("WAYBACK-missing", missing), tampered,
      { ...row("OTHER", found), receipt_kind: "scan" },
    ]);
    assert.deepEqual(timeline.map((item) => item.standing), [
      "integrity-unconfirmed", "status-unknown", "declared",
    ]);
    assert.equal(timeline[1]?.receiptRef, "WAYBACK-missing");
    assert.equal(timeline[2]?.receiptRef, "WAYBACK-found");
  });
});
