import { describe, expect, it } from "vitest";

import { assessPriority } from "../prioritization";

describe("defensive CVE prioritisation", () => {
  it("raises priority when exploitation evidence is stronger", () => {
    const baseline = assessPriority({ cvssBaseScore: 9.8, epssProbability: 0.02, epssPercentile: 0.2 });
    const exploited = assessPriority({
      cvssBaseScore: 9.8,
      epssProbability: 0.8,
      epssPercentile: 0.98,
      knownExploited: true,
      ransomwareObserved: true,
    });
    expect(exploited.score).toBeGreaterThan(baseline.score);
    expect(["urgent", "critical"]).toContain(exploited.band);
  });

  it("clamps malformed numerical inputs to the bounded model", () => {
    const result = assessPriority({ cvssBaseScore: 99, epssProbability: 50, epssPercentile: 50 });
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("never states target vulnerability as a conclusion", () => {
    const result = assessPriority({ knownExploited: true });
    expect(result.caveat).toMatch(/not proof/i);
  });
});
