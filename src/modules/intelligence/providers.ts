/**
 * Read-only public security intelligence adapters.
 *
 * These functions never send traffic to a target. Every request destination is
 * checked against the fixed service registry before fetch. Provider failure is
 * returned as typed unavailability rather than converted into a clean result.
 */

import {
  assertAllowedSecurityServiceUrl,
  type SecurityServiceId,
} from "./service-registry";

export type IntelligenceUnavailability =
  | "timeout"
  | "rate_limited"
  | "provider_error"
  | "malformed_response"
  | "not_found";

export type IntelligenceResult<T> =
  | { ok: true; source: SecurityServiceId; retrievedAt: string; value: T }
  | {
      ok: false;
      source: SecurityServiceId;
      retrievedAt: string;
      kind: IntelligenceUnavailability;
      reason: string;
    };

export interface EpssRecord {
  cve: string;
  epss: number;
  percentile: number;
  date: string | null;
}

export interface KevRecord {
  cve: string;
  vendorProject: string | null;
  product: string | null;
  vulnerabilityName: string | null;
  dateAdded: string | null;
  dueDate: string | null;
  requiredAction: string | null;
  knownRansomwareCampaignUse: string | null;
}

export interface NvdRecord {
  cve: string;
  published: string | null;
  lastModified: string | null;
  description: string | null;
  cvssBaseScore: number | null;
  cvssSeverity: string | null;
}

export interface GithubAdvisoryRecord {
  ghsaId: string;
  cveId: string | null;
  summary: string;
  severity: string;
  publishedAt: string | null;
  updatedAt: string | null;
}

async function readJson(
  source: SecurityServiceId,
  url: string,
  init: RequestInit = {},
): Promise<IntelligenceResult<unknown>> {
  assertAllowedSecurityServiceUrl(source, url);
  const retrievedAt = new Date().toISOString();

  try {
    const response = await fetch(url, {
      ...init,
      method: init.method ?? "GET",
      signal: AbortSignal.timeout(12_000),
      headers: {
        accept: "application/json",
        ...(init.headers ?? {}),
      },
    });

    if (response.status === 404) {
      return { ok: false, source, retrievedAt, kind: "not_found", reason: "Provider returned 404." };
    }
    if (response.status === 429) {
      return { ok: false, source, retrievedAt, kind: "rate_limited", reason: "Provider rate limit reached." };
    }
    if (!response.ok) {
      return {
        ok: false,
        source,
        retrievedAt,
        kind: "provider_error",
        reason: `Provider returned HTTP ${response.status}.`,
      };
    }

    try {
      return { ok: true, source, retrievedAt, value: await response.json() };
    } catch {
      return {
        ok: false,
        source,
        retrievedAt,
        kind: "malformed_response",
        reason: "Provider returned a response that was not valid JSON.",
      };
    }
  } catch (error) {
    return {
      ok: false,
      source,
      retrievedAt,
      kind: error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "provider_error",
      reason: error instanceof Error ? error.message : "Unknown provider failure.",
    };
  }
}

export async function lookupEpss(cve: string): Promise<IntelligenceResult<EpssRecord | null>> {
  const normalized = cve.trim().toUpperCase();
  const url = `https://api.first.org/data/v1/epss?cve=${encodeURIComponent(normalized)}`;
  const raw = await readJson("first_epss", url);
  if (!raw.ok) return raw;

  const body = raw.value as { data?: Array<{ cve?: string; epss?: string; percentile?: string; date?: string }> };
  const row = body.data?.[0];
  return {
    ok: true,
    source: "first_epss",
    retrievedAt: raw.retrievedAt,
    value: row?.cve
      ? {
          cve: row.cve,
          epss: Number(row.epss ?? 0),
          percentile: Number(row.percentile ?? 0),
          date: row.date ?? null,
        }
      : null,
  };
}

export async function lookupCisaKev(cve: string): Promise<IntelligenceResult<KevRecord | null>> {
  const normalized = cve.trim().toUpperCase();
  const url = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
  const raw = await readJson("cisa_kev", url);
  if (!raw.ok) return raw;

  const body = raw.value as {
    vulnerabilities?: Array<{
      cveID?: string;
      vendorProject?: string;
      product?: string;
      vulnerabilityName?: string;
      dateAdded?: string;
      dueDate?: string;
      requiredAction?: string;
      knownRansomwareCampaignUse?: string;
    }>;
  };
  const row = body.vulnerabilities?.find((entry) => entry.cveID?.toUpperCase() === normalized);

  return {
    ok: true,
    source: "cisa_kev",
    retrievedAt: raw.retrievedAt,
    value: row
      ? {
          cve: normalized,
          vendorProject: row.vendorProject ?? null,
          product: row.product ?? null,
          vulnerabilityName: row.vulnerabilityName ?? null,
          dateAdded: row.dateAdded ?? null,
          dueDate: row.dueDate ?? null,
          requiredAction: row.requiredAction ?? null,
          knownRansomwareCampaignUse: row.knownRansomwareCampaignUse ?? null,
        }
      : null,
  };
}

export async function lookupNvdCve(cve: string): Promise<IntelligenceResult<NvdRecord | null>> {
  const normalized = cve.trim().toUpperCase();
  const url = `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(normalized)}`;
  const raw = await readJson("nvd", url, {
    headers: process.env["NVD_API_KEY"] ? { apiKey: process.env["NVD_API_KEY"] as string } : undefined,
  });
  if (!raw.ok) return raw;

  const body = raw.value as {
    vulnerabilities?: Array<{
      cve?: {
        id?: string;
        published?: string;
        lastModified?: string;
        descriptions?: Array<{ lang?: string; value?: string }>;
        metrics?: {
          cvssMetricV31?: Array<{ cvssData?: { baseScore?: number; baseSeverity?: string } }>;
          cvssMetricV30?: Array<{ cvssData?: { baseScore?: number; baseSeverity?: string } }>;
        };
      };
    }>;
  };

  const item = body.vulnerabilities?.[0]?.cve;
  if (!item?.id) {
    return { ok: true, source: "nvd", retrievedAt: raw.retrievedAt, value: null };
  }

  const cvss =
    item.metrics?.cvssMetricV31?.[0]?.cvssData ??
    item.metrics?.cvssMetricV30?.[0]?.cvssData;

  return {
    ok: true,
    source: "nvd",
    retrievedAt: raw.retrievedAt,
    value: {
      cve: item.id,
      published: item.published ?? null,
      lastModified: item.lastModified ?? null,
      description: item.descriptions?.find((d) => d.lang === "en")?.value ?? null,
      cvssBaseScore: cvss?.baseScore ?? null,
      cvssSeverity: cvss?.baseSeverity ?? null,
    },
  };
}

export async function lookupGithubAdvisoryByCve(
  cve: string,
): Promise<IntelligenceResult<GithubAdvisoryRecord | null>> {
  const normalized = cve.trim().toUpperCase();
  const url = `https://api.github.com/advisories?cve_id=${encodeURIComponent(normalized)}&per_page=1`;
  const headers: Record<string, string> = {
    "x-github-api-version": "2022-11-28",
  };
  if (process.env["GITHUB_TOKEN"]) headers.authorization = `Bearer ${process.env["GITHUB_TOKEN"]}`;

  const raw = await readJson("github_advisories", url, { headers });
  if (!raw.ok) return raw;

  const rows = raw.value as Array<{
    ghsa_id?: string;
    cve_id?: string | null;
    summary?: string;
    severity?: string;
    published_at?: string | null;
    updated_at?: string | null;
  }>;
  const row = rows[0];
  return {
    ok: true,
    source: "github_advisories",
    retrievedAt: raw.retrievedAt,
    value: row?.ghsa_id
      ? {
          ghsaId: row.ghsa_id,
          cveId: row.cve_id ?? null,
          summary: row.summary ?? row.ghsa_id,
          severity: row.severity ?? "unknown",
          publishedAt: row.published_at ?? null,
          updatedAt: row.updated_at ?? null,
        }
      : null,
  };
}

export interface CveIntelligenceBundle {
  cve: string;
  epss: IntelligenceResult<EpssRecord | null>;
  kev: IntelligenceResult<KevRecord | null>;
  nvd: IntelligenceResult<NvdRecord | null>;
  github: IntelligenceResult<GithubAdvisoryRecord | null>;
}

/** Fan out only to fixed, read-only intelligence services. */
export async function enrichCve(cve: string): Promise<CveIntelligenceBundle> {
  const normalized = cve.trim().toUpperCase();
  const [epss, kev, nvd, github] = await Promise.all([
    lookupEpss(normalized),
    lookupCisaKev(normalized),
    lookupNvdCve(normalized),
    lookupGithubAdvisoryByCve(normalized),
  ]);
  return { cve: normalized, epss, kev, nvd, github };
}
