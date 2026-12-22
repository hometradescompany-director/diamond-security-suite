import { describe, expect, it } from "vitest";

import { compareSboms, parseSbom } from "../index";

describe("SBOM normalisation", () => {
  it("normalises CycloneDX components", () => {
    const parsed = parseSbom(JSON.stringify({
      bomFormat: "CycloneDX",
      specVersion: "1.6",
      components: [
        { type: "library", name: "react", version: "19.2.0", purl: "pkg:npm/react@19.2.0" },
        { type: "library", name: "vite", version: "8.1.5", purl: "pkg:npm/vite@8.1.5" },
      ],
    }));
    expect(parsed.format).toBe("cyclonedx");
    expect(parsed.components).toHaveLength(2);
    expect(parsed.components[0]?.ecosystem).toBe("npm");
  });

  it("normalises SPDX packages", () => {
    const parsed = parseSbom(JSON.stringify({
      spdxVersion: "SPDX-2.3",
      packages: [
        {
          name: "requests",
          versionInfo: "2.32.0",
          externalRefs: [
            {
              referenceCategory: "PACKAGE-MANAGER",
              referenceType: "purl",
              referenceLocator: "pkg:pypi/requests@2.32.0",
            },
          ],
          licenseConcluded: "Apache-2.0",
        },
      ],
    }));
    expect(parsed.format).toBe("spdx");
    expect(parsed.components[0]?.ecosystem).toBe("pypi");
    expect(parsed.components[0]?.licenses).toContain("Apache-2.0");
  });

  it("makes dependency drift explicit", () => {
    const before = parseSbom(JSON.stringify({
      bomFormat: "CycloneDX",
      components: [
        { name: "react", version: "19.1.0", purl: "pkg:npm/react@19.1.0" },
        { name: "old-lib", version: "1.0.0", purl: "pkg:npm/old-lib@1.0.0" },
      ],
    }));
    const after = parseSbom(JSON.stringify({
      bomFormat: "CycloneDX",
      components: [
        { name: "react", version: "19.2.0", purl: "pkg:npm/react@19.2.0" },
        { name: "new-lib", version: "2.0.0", purl: "pkg:npm/new-lib@2.0.0" },
      ],
    }));
    const drift = compareSboms(before, after);
    expect(drift.changed).toEqual([
      { ecosystem: "npm", name: "react", before: "19.1.0", after: "19.2.0" },
    ]);
    expect(drift.added.map((item) => item.name)).toEqual(["new-lib"]);
    expect(drift.removed.map((item) => item.name)).toEqual(["old-lib"]);
  });

  it("refuses unknown JSON shapes instead of guessing", () => {
    expect(() => parseSbom(JSON.stringify({ packages: [] }))).toThrow(/identify SBOM format/i);
  });
});
