export type PriorityBand = "routine" | "elevated" | "urgent" | "critical";

export interface PriorityInput {
  cvssBaseScore?: number | null;
  epssProbability?: number | null;
  epssPercentile?: number | null;
  knownExploited?: boolean;
  ransomwareObserved?: boolean;
}

export interface PriorityAssessment {
  score: number;
  band: PriorityBand;
  reasons: string[];
  caveat: string;
}

/**
 * Defensive triage only.
 *
 * This does not claim exploitability on a particular target. It combines
 * public vulnerability intelligence into a bounded 0..100 queueing signal.
 */
export function assessPriority(input: PriorityInput): PriorityAssessment {
  const reasons: string[] = [];
  let score = 0;

  if (typeof input.cvssBaseScore === "number" && Number.isFinite(input.cvssBaseScore)) {
    const bounded = Math.max(0, Math.min(10, input.cvssBaseScore));
    score += bounded * 4;
    reasons.push(`CVSS base score ${bounded.toFixed(1)} contributes severity context.`);
  }

  if (typeof input.epssProbability === "number" && Number.isFinite(input.epssProbability)) {
    const bounded = Math.max(0, Math.min(1, input.epssProbability));
    score += bounded * 25;
    reasons.push(`EPSS probability ${(bounded * 100).toFixed(2)}% contributes exploitation-likelihood context.`);
  }

  if (typeof input.epssPercentile === "number" && Number.isFinite(input.epssPercentile)) {
    const bounded = Math.max(0, Math.min(1, input.epssPercentile));
    score += bounded * 10;
    reasons.push(`EPSS percentile ${(bounded * 100).toFixed(2)}% contributes relative-priority context.`);
  }

  if (input.knownExploited) {
    score += 20;
    reasons.push("CISA KEV lists the CVE as known exploited.");
  }

  if (input.ransomwareObserved) {
    score += 10;
    reasons.push("The KEV record indicates observed ransomware-campaign use.");
  }

  const boundedScore = Math.max(0, Math.min(100, Math.round(score)));
  const band: PriorityBand =
    boundedScore >= 85 ? "critical" :
    boundedScore >= 65 ? "urgent" :
    boundedScore >= 40 ? "elevated" :
    "routine";

  return {
    score: boundedScore,
    band,
    reasons,
    caveat:
      "Priority is a queueing aid from public intelligence, not proof that an authorised target is vulnerable or reachable.",
  };
}
