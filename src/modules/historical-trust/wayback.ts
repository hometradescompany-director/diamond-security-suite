import { absent, declared, type Field } from "../provenance/typed-absence";

export const WAYBACK_IMPORT_OPERATION = "history.wayback_import";
export const WAYBACK_WITNESS_CONTRACT = "DiamondHistoricalWitness/v1";
export const MAX_WAYBACK_METADATA_BYTES = 16_384;

const SOURCE = "Internet Archive Wayback Availability API";
const SOURCE_DOCS = "https://archive.org/help/wayback_api.php";

type PlainObject = Record<string, unknown>;

function object(value: unknown): PlainObject | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as PlainObject)
    : null;
}

/**
 * First slice: only the exact, explicitly registered public site root.
 * No discovery, subdomains, private names, credentials, paths, queries, or redirects.
 * This is syntactic scope validation, not DNS or ownership verification.
 */
export function publicSiteRoot(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300 || /[\s\\]/u.test(value)) return null;
  if (!/^https?:\/\/[a-zA-Z0-9.-]+\/?$/.test(value)) return null;
  try {
    const url = new URL(value);
    const host = url.hostname;
    const labels = host.split(".");
    if (
      labels.length < 2 ||
      !/^[a-z]{2,63}$/.test(labels.at(-1) ?? "") ||
      labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      ["local", "localhost", "internal", "lan", "home", "onion", "arpa"].includes(labels.at(-1) ?? "")
    ) return null;
    if (url.pathname !== "/" || url.search || url.hash || url.port || url.username || url.password)
      return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Strict UTC 14-digit timestamp; rejects rollover dates such as 20260230. */
export function waybackTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{14}$/.test(value)) return null;
  if (Number(value.slice(0, 4)) < 1900) return null;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(8, 10)}:${value.slice(10, 12)}:${value.slice(12, 14)}.000Z`;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString() === iso ? iso : null;
}

export function waybackTargetAllowed(kind: string, identifier: string): boolean {
  const canonical = publicSiteRoot(identifier);
  return kind === "service" && canonical !== null && identifier === canonical;
}

export interface HistoricalAnchor {
  captureTimestamp: string;
  capturedAt: string;
  replayUrl: string;
  archiveReportedStatus: string;
  relativeToRequested: "earlier" | "exact" | "later";
  offsetSeconds: number;
}

export interface HistoricalWitness {
  contract: typeof WAYBACK_WITNESS_CONTRACT;
  source: typeof SOURCE;
  sourceDocumentation: typeof SOURCE_DOCS;
  acquisition: "operator_supplied_metadata";
  transportStanding: "not_independently_retrieved";
  targetRef: string;
  targetUrl: string;
  recordedBy: string;
  observedAt: string;
  requestedTimestamp: string;
  requestedAt: string;
  sourceResponseSha256: string;
  result: Field<HistoricalAnchor>;
  truthStanding: "declared_archive_metadata";
  grantsAuthority: false;
  verifiesPageContent: false;
}

export interface HistoricalWitnessEnvelope {
  witness: HistoricalWitness;
  contentHash: string;
}

function invalid(reason: string): never {
  // Never interpolate the untrusted metadata or a rejected URL into failures.
  throw new Error("Wayback metadata rejected: " + reason);
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Canonical key order for reconstruction after JSONB reorders object properties. */
function canonicalJson(value: unknown, depth = 0): string {
  if (depth > 12) throw new Error("Witness nesting exceeds bound");
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length > 128) throw new Error("Witness array exceeds bound");
    return "[" + value.map((item) => canonicalJson(item, depth + 1)).join(",") + "]";
  }
  const record = object(value);
  if (!record || Object.keys(record).length > 128) throw new Error("Invalid witness object");
  return "{" + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ":" + canonicalJson(record[key], depth + 1),
  ).join(",") + "}";
}

export async function verifyHistoricalWitnessIntegrity(
  witness: unknown,
  expectedContentHash: string,
): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(expectedContentHash)) return false;
  try {
    const encoded = canonicalJson(witness);
    return new TextEncoder().encode(encoded).length <= MAX_WAYBACK_METADATA_BYTES &&
      await sha256(encoded) === expectedContentHash;
  } catch {
    return false;
  }
}

/** Pure, offline import. No archived response body, fetch, or trust promotion. */
export async function createHistoricalWitness(input: {
  targetRef: string;
  targetKind: string;
  targetIdentifier: string;
  recordedBy: string;
  observedAt: Date;
  requestedTimestamp: string;
  metadataJson: string;
}): Promise<HistoricalWitnessEnvelope> {
  if (!waybackTargetAllowed(input.targetKind, input.targetIdentifier)) invalid("target scope");
  if (!input.targetRef || input.targetRef.length > 128 || !input.recordedBy || input.recordedBy.length > 128)
    invalid("missing bounded local identity");
  const targetUrl = input.targetIdentifier;
  const observed = input.observedAt.getTime();
  const requestedAt = waybackTimestamp(input.requestedTimestamp);
  if (!Number.isFinite(observed) || !requestedAt || Date.parse(requestedAt) > observed)
    invalid("invalid or future requested timestamp");
  const observedAt = input.observedAt.toISOString();

  if (typeof input.metadataJson !== "string" ||
      new TextEncoder().encode(input.metadataJson).length > MAX_WAYBACK_METADATA_BYTES)
    invalid("metadata size");
  let raw: unknown;
  try { raw = JSON.parse(input.metadataJson); } catch { invalid("invalid JSON"); }
  const response = object(raw);
  const snapshots = object(response?.["archived_snapshots"]);
  if (!response || !snapshots) invalid("expected Availability API object");
  // Echo fields are optional in the API; if supplied, they must agree.
  if ("url" in response && publicSiteRoot(response["url"]) !== targetUrl) invalid("target echo differs");
  if ("timestamp" in response && response["timestamp"] !== input.requestedTimestamp)
    invalid("requested timestamp echo differs");
  if (Object.keys(snapshots).some((key) => key !== "closest")) invalid("unsupported snapshot shape");

  let result: Field<HistoricalAnchor>;
  if (!("closest" in snapshots)) {
    result = absent("status-unknown", "Archive metadata returned no accessible nearest capture; absence does not establish nonexistence.");
  } else {
    const closest = object(snapshots["closest"]);
    if (!closest || typeof closest["available"] !== "boolean") invalid("invalid capture availability");
    if (closest["available"] === false) {
      result = absent("status-unknown", "Archive metadata reports capture unavailable; absence does not establish nonexistence.");
    } else {
      const timestamp = closest["timestamp"];
      const capturedAt = waybackTimestamp(timestamp);
      const status = closest["status"];
      const replay = closest["url"];
      if (typeof timestamp !== "string" || !capturedAt || Date.parse(capturedAt) > observed)
        invalid("invalid or future capture timestamp");
      if (typeof status !== "string" || !/^[1-5]\d{2}$/.test(status)) invalid("invalid reported status");
      if (typeof replay !== "string" || replay.length > 512) invalid("invalid replay pointer");
      const matched = /^https?:\/\/web\.archive\.org\/web\/(\d{14})\/(https?:\/\/[^\s]+)$/.exec(replay);
      if (!matched || matched[1] !== timestamp || publicSiteRoot(matched[2]) !== targetUrl)
        invalid("replay pointer does not match exact target and capture");
      const offsetSeconds = (Date.parse(capturedAt) - Date.parse(requestedAt)) / 1000;
      result = declared<HistoricalAnchor>({
        captureTimestamp: timestamp,
        capturedAt,
        replayUrl: `https://web.archive.org/web/${timestamp}/${targetUrl}`,
        archiveReportedStatus: status,
        relativeToRequested: offsetSeconds < 0 ? "earlier" : offsetSeconds > 0 ? "later" : "exact",
        offsetSeconds,
      }, { source: SOURCE, confidence: "declared", at: observedAt });
    }
  }
  const witness: HistoricalWitness = {
    contract: WAYBACK_WITNESS_CONTRACT,
    source: SOURCE,
    sourceDocumentation: SOURCE_DOCS,
    acquisition: "operator_supplied_metadata",
    transportStanding: "not_independently_retrieved",
    targetRef: input.targetRef,
    targetUrl,
    recordedBy: input.recordedBy,
    observedAt,
    requestedTimestamp: input.requestedTimestamp,
    requestedAt,
    sourceResponseSha256: await sha256(input.metadataJson),
    result,
    truthStanding: "declared_archive_metadata",
    grantsAuthority: false,
    verifiesPageContent: false,
  };
  return { witness, contentHash: await sha256(canonicalJson(witness)) };
}

export type TimelineAnchor =
  | { receiptRef: string; standing: "integrity-unconfirmed" }
  | {
      receiptRef: string;
      standing: "declared" | "status-unknown";
      targetUrl: string;
      requestedAt: string;
      observedAt: string;
      capturedAt: string | null;
      offsetSeconds: number | null;
      contentHash: string;
    };

/** Read projection over existing receipts, not a new mutable timeline store. */
export async function projectHistoricalTimeline(
  receipts: readonly {
    receipt_ref: string;
    receipt_kind: string;
    content_hash: string | null;
    detail: unknown;
  }[],
): Promise<TimelineAnchor[]> {
  const entries: TimelineAnchor[] = [];
  for (const row of receipts.slice(0, 50)) {
    if (row.receipt_kind !== "import" || !row.receipt_ref.startsWith("WAYBACK-")) continue;
    const rejected = { receiptRef: row.receipt_ref, standing: "integrity-unconfirmed" as const };
    const witness = object(row.detail);
    if (
      !witness ||
      witness["contract"] !== WAYBACK_WITNESS_CONTRACT ||
      witness["acquisition"] !== "operator_supplied_metadata" ||
      witness["transportStanding"] !== "not_independently_retrieved" ||
      witness["truthStanding"] !== "declared_archive_metadata" ||
      witness["grantsAuthority"] !== false ||
      witness["verifiesPageContent"] !== false ||
      !row.content_hash ||
      !(await verifyHistoricalWitnessIntegrity(row.detail, row.content_hash))
    ) {
      entries.push(rejected);
      continue;
    }
    const targetUrl = witness["targetUrl"];
    const requestedAt = witness["requestedAt"];
    const observedAt = witness["observedAt"];
    const outcome = object(witness["result"]);
    const requested = waybackTimestamp(witness["requestedTimestamp"]);
    if (
      typeof targetUrl !== "string" || publicSiteRoot(targetUrl) !== targetUrl ||
      typeof requestedAt !== "string" || !requested || requested !== requestedAt ||
      typeof observedAt !== "string" || !Number.isFinite(Date.parse(observedAt)) ||
      Date.parse(requestedAt) > Date.parse(observedAt) || !outcome
    ) {
      entries.push(rejected);
      continue;
    }
    const base = { receiptRef: row.receipt_ref, targetUrl, requestedAt, observedAt, contentHash: row.content_hash };
    if (outcome["present"] === false && outcome["kind"] === "status-unknown") {
      entries.push({ ...base, standing: "status-unknown", capturedAt: null, offsetSeconds: null });
      continue;
    }
    const anchor = object(outcome["value"]);
    const capturedAt = waybackTimestamp(anchor?.["captureTimestamp"]);
    const offset = anchor?.["offsetSeconds"];
    if (
      outcome["present"] !== true || outcome["confidence"] !== "declared" ||
      !anchor || !capturedAt || anchor["capturedAt"] !== capturedAt ||
      Date.parse(capturedAt) > Date.parse(observedAt) ||
      anchor["replayUrl"] !== `https://web.archive.org/web/${anchor["captureTimestamp"]}/${targetUrl}` ||
      typeof offset !== "number" || offset !== (Date.parse(capturedAt) - Date.parse(requestedAt)) / 1000
    ) {
      entries.push(rejected);
      continue;
    }
    entries.push({ ...base, standing: "declared", capturedAt, offsetSeconds: offset });
  }
  // Order by requested historical time, not import order; misses and rejected
  // receipts remain visible. This is a bounded projection of the latest receipt window.
  return entries.sort((a, b) => {
    const aa = "requestedAt" in a ? a.requestedAt : "";
    const bb = "requestedAt" in b ? b.requestedAt : "";
    return aa.localeCompare(bb) || a.receiptRef.localeCompare(b.receiptRef);
  });
}
