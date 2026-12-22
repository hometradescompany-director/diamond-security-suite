/**
 * Diamond security intelligence service registry.
 *
 * Every network-reachable intelligence provider is declared here with a fixed
 * origin and path prefix. The runtime never accepts an arbitrary provider URL.
 * These services only enrich already-authorised defensive work.
 */

export type SecurityServiceId = "osv" | "github_advisories" | "first_epss" | "cisa_kev" | "nvd";

export interface SecurityServiceDefinition {
  id: SecurityServiceId;
  label: string;
  purpose: "package_advisories" | "cve_metadata" | "exploit_likelihood" | "known_exploitation";
  baseUrl: string;
  allowedPathPrefix: string;
  auth: "none" | "optional_bearer";
  networkMode: "read_only";
  sendsTargetTraffic: false;
  acceptsUploads: false;
}

export const SECURITY_SERVICE_REGISTRY: readonly SecurityServiceDefinition[] = [
  {
    id: "osv",
    label: "OSV.dev",
    purpose: "package_advisories",
    baseUrl: "https://api.osv.dev",
    allowedPathPrefix: "/v1/query",
    auth: "none",
    networkMode: "read_only",
    sendsTargetTraffic: false,
    acceptsUploads: false,
  },
  {
    id: "github_advisories",
    label: "GitHub Advisory Database",
    purpose: "package_advisories",
    baseUrl: "https://api.github.com",
    allowedPathPrefix: "/advisories",
    auth: "optional_bearer",
    networkMode: "read_only",
    sendsTargetTraffic: false,
    acceptsUploads: false,
  },
  {
    id: "first_epss",
    label: "FIRST EPSS",
    purpose: "exploit_likelihood",
    baseUrl: "https://api.first.org",
    allowedPathPrefix: "/data/v1/epss",
    auth: "none",
    networkMode: "read_only",
    sendsTargetTraffic: false,
    acceptsUploads: false,
  },
  {
    id: "cisa_kev",
    label: "CISA Known Exploited Vulnerabilities",
    purpose: "known_exploitation",
    baseUrl: "https://www.cisa.gov",
    allowedPathPrefix: "/sites/default/files/feeds/known_exploited_vulnerabilities.json",
    auth: "none",
    networkMode: "read_only",
    sendsTargetTraffic: false,
    acceptsUploads: false,
  },
  {
    id: "nvd",
    label: "NIST National Vulnerability Database",
    purpose: "cve_metadata",
    baseUrl: "https://services.nvd.nist.gov",
    allowedPathPrefix: "/rest/json/cves/2.0",
    auth: "optional_bearer",
    networkMode: "read_only",
    sendsTargetTraffic: false,
    acceptsUploads: false,
  },
] as const;

const BY_ID = new Map(SECURITY_SERVICE_REGISTRY.map((service) => [service.id, service]));

export function securityService(id: SecurityServiceId): SecurityServiceDefinition {
  const service = BY_ID.get(id);
  if (!service) throw new Error(`Unknown Diamond security service '${id}'.`);
  return service;
}

/**
 * Refuse any network destination not declared in the registry.
 * Query parameters may vary, but origin and provider path may not.
 */
export function isAllowedSecurityServiceUrl(id: SecurityServiceId, candidate: string): boolean {
  try {
    const service = securityService(id);
    const url = new URL(candidate);
    const base = new URL(service.baseUrl);
    return (
      url.protocol === "https:" &&
      url.origin === base.origin &&
      (url.pathname === service.allowedPathPrefix ||
        url.pathname.startsWith(`${service.allowedPathPrefix}/`))
    );
  } catch {
    return false;
  }
}

export function assertAllowedSecurityServiceUrl(id: SecurityServiceId, candidate: string): void {
  if (!isAllowedSecurityServiceUrl(id, candidate)) {
    throw new Error(`Diamond refused an undeclared intelligence destination for '${id}'.`);
  }
}
