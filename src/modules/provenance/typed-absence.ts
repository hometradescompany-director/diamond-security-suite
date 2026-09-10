// Typed absence — imported doctrine, standalone implementation.
//
// Adapted from Atlas `src/modules/holonarchy/types.ts` (commit
// 5a1c032e815b9a461cea79d0148fc37d863e2ad0). Only the absence/evidence
// vocabulary Diamond actually uses is carried across; the Atlas holonarchy
// ontology is NOT duplicated here.
//
// Absence is never silent and never one fact.

export type AbsenceKind =
  | "never-existed"
  | "not-locatable"
  | "deliberately-withheld"
  | "superseded"
  | "corrupted"
  | "rejected"
  | "provenance-lost"
  | "status-unknown"
  | "not-yet-declared";

export type EpistemicStanding =
  | "established"
  | "deferred"
  | "declared"
  | "observed"
  | "contested"
  | "unknown";

export interface EvidenceRef {
  id: string;
  source: string;
  detail: string;
  confidence: "observed" | "declared";
}

export interface Present<T> {
  present: true;
  value: T;
  source: string;
  confidence: "observed" | "declared";
  at: string;
}

export interface Absent {
  present: false;
  kind: AbsenceKind;
  note: string;
}

export type Field<T> = Present<T> | Absent;

export function absent(kind: AbsenceKind, note = ""): Absent {
  return { present: false, kind, note };
}

export function declared<T>(
  value: T,
  meta: { source: string; confidence?: "observed" | "declared"; at?: string },
): Present<T> {
  return {
    present: true,
    value,
    source: meta.source,
    confidence: meta.confidence ?? "declared",
    at: meta.at ?? "not_recorded",
  };
}

export function ev(
  id: string,
  source: string,
  detail: string,
  confidence: "observed" | "declared" = "observed",
): EvidenceRef {
  return { id, source, detail, confidence };
}

export function isPresent<T>(field: Field<T>): field is Present<T> {
  return field.present;
}
