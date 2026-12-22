import type {
  CerebroObservation,
  CerebroRelationshipCandidate,
  DevelopmentSnapshot,
} from "./types";

export interface CorrelationOptions {
  maxDeltaMs?: number;
}

const time = (value: string) => {
  const t = Date.parse(value);
  if (!Number.isFinite(t)) throw new Error(`Invalid ISO timestamp: ${value}`);
  return t;
};

/**
 * Produce temporal-association candidates without upgrading them to causality.
 *
 * The output is deliberately cheap and machine-generated. A later mechanism,
 * reproduction, or independent evidence is required before any causal claim.
 */
export function correlateDevelopmentContext(
  observations: readonly CerebroObservation[],
  snapshots: readonly DevelopmentSnapshot[],
  options: CorrelationOptions = {},
): CerebroRelationshipCandidate[] {
  const maxDeltaMs = options.maxDeltaMs ?? 6 * 60 * 60 * 1000;
  const out: CerebroRelationshipCandidate[] = [];

  for (const observation of observations) {
    const observedAt = time(observation.observedAt);
    for (const snapshot of snapshots) {
      const deltaMs = observedAt - time(snapshot.observedAt);
      if (Math.abs(deltaMs) > maxDeltaMs) continue;

      out.push({
        id: `cerebro.relationship.${observation.eventId}.${snapshot.eventId}`,
        leftEventId: observation.eventId,
        rightEventId: snapshot.eventId,
        kind: "temporal_association",
        standing: "hypothesis",
        deltaMs,
        summary:
          deltaMs === 0
            ? "Capture anomaly and development snapshot share an observation timestamp."
            : `Capture anomaly occurred ${Math.abs(deltaMs)}ms ${deltaMs > 0 ? "after" : "before"} the development snapshot.`,
        causal: false,
      });
    }
  }

  return out.sort((a, b) => Math.abs(a.deltaMs) - Math.abs(b.deltaMs));
}
