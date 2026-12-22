import { describe, expect, it } from "vitest";

import {
  SECURITY_SERVICE_REGISTRY,
  assertAllowedSecurityServiceUrl,
  isAllowedSecurityServiceUrl,
} from "../service-registry";

describe("Diamond security intelligence registry", () => {
  it("declares only read-only non-target services", () => {
    for (const service of SECURITY_SERVICE_REGISTRY) {
      expect(service.networkMode).toBe("read_only");
      expect(service.sendsTargetTraffic).toBe(false);
      expect(service.acceptsUploads).toBe(false);
      expect(service.baseUrl.startsWith("https://")).toBe(true);
    }
  });

  it("allows declared provider URLs", () => {
    expect(isAllowedSecurityServiceUrl("osv", "https://api.osv.dev/v1/query")).toBe(true);
    expect(isAllowedSecurityServiceUrl("github_advisories", "https://api.github.com/advisories?per_page=50")).toBe(true);
    expect(isAllowedSecurityServiceUrl("first_epss", "https://api.first.org/data/v1/epss?cve=CVE-2024-0001")).toBe(true);
    expect(
      isAllowedSecurityServiceUrl(
        "cisa_kev",
        "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
      ),
    ).toBe(true);
    expect(
      isAllowedSecurityServiceUrl(
        "nvd",
        "https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=CVE-2024-0001",
      ),
    ).toBe(true);
  });

  it("refuses origin drift and lookalike paths", () => {
    expect(isAllowedSecurityServiceUrl("osv", "https://example.com/v1/query")).toBe(false);
    expect(isAllowedSecurityServiceUrl("github_advisories", "http://api.github.com/advisories")).toBe(false);
    expect(isAllowedSecurityServiceUrl("first_epss", "https://api.first.org/other")).toBe(false);
    expect(() => assertAllowedSecurityServiceUrl("cisa_kev", "https://www.cisa.gov/")).toThrow(/refused/i);
  });
});
