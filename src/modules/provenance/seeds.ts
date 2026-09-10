// Diamond seed register and promotion receipts — imported standing.
//
// Carried across from Atlas at commit
// 5a1c032e815b9a461cea79d0148fc37d863e2ad0
// (`src/modules/holonarchy/seeds/register.ts` and `promotions.ts`).
//
// Only the Diamond identities travel. Copying a record does not promote its
// standing: `seed.diamond-runtime-expansion` stays `deferred / no_runtime`
// here exactly as it stood in Atlas, and an invariant test enforces that.
//
// Promotion receipts are append-only. Never edit or delete an entry; a later
// decision is recorded as an additional receipt.

import { absent, declared, ev, type EvidenceRef, type EpistemicStanding, type Field } from "./typed-absence";

export type RuntimeCeiling =
  | "no_runtime"
  | "inspection_only"
  | "read_only_projection"
  | "bounded_implementation"
  | "unknown";

export type SeedRuntimeAlignment =
  | "aligned_deferred"
  | "aligned_implemented"
  | "divergent"
  | "unknown";

export interface SeedRecord {
  id: string;
  name: string;
  aliases: string[];
  sourceRecords: EvidenceRef[];
  standing: EpistemicStanding;
  runtimeCeiling: RuntimeCeiling;
  observedImplementation: Field<string>;
  alignment: SeedRuntimeAlignment;
  predecessor: Field<string>;
  successor: Field<string>;
  transitionReceipt: Field<string>;
  notes: string;
}

export const SEED_REGISTER: readonly SeedRecord[] = [
  {
    id: "seed.diamond-runtime-expansion",
    name: "Diamond — runtime expansion",
    aliases: ["diamond-runtime-expansion"],
    sourceRecords: [
      ev(
        "e.seed.diamond.mem",
        "docs/provenance/source-records/diamond-security-seed.md",
        "States Diamond runtime expansion is a deferred seed only, with no implementation.",
        "declared",
      ),
      ev(
        "e.seed.diamond.correction",
        "src/modules/provenance/seeds.ts#PROM-DIAMOND-IFACE-2026-09-09",
        "Corrective receipt re-attributing the bounded interface to its own identity and returning runtime expansion to deferred.",
        "declared",
      ),
    ],
    standing: "deferred",
    runtimeCeiling: "no_runtime",
    observedImplementation: absent(
      "not-yet-declared",
      "The observed src/modules/diamond/ code is the bounded interface, recorded under seed.diamond-bounded-interface. No runtime expansion beyond that bounded scope was observed in this repository either.",
    ),
    alignment: "aligned_deferred",
    predecessor: declared("seed.diamond-bounded-interface", {
      source: "src/modules/provenance/seeds.ts#PROM-DIAMOND-IFACE-2026-09-09",
      confidence: "declared",
      at: "2026-09-09",
    }),
    successor: absent("not-yet-declared"),
    transitionReceipt: absent(
      "not-yet-declared",
      "PROM-DIAMOND-2026-09-08 is preserved as history but authorises the bounded interface, not runtime expansion. Creating the Diamond Security Suite repository did not authorise it either.",
    ),
    notes:
      "Successor of the bounded interface. Covers what remains explicitly deferred: authenticated testing, third-party targets, any probe tier above simulated_exploit, autonomous scheduling, and comparable future runtime, commercial, permission, spending, Guardian or agentic expansion.",
  },
  {
    id: "seed.diamond-bounded-interface",
    name: "Diamond — bounded defensive interface",
    aliases: ["diamond-bounded-interface", "diamond"],
    sourceRecords: [
      ev(
        "e.seed.diamond-iface.module",
        "src/modules/diamond/",
        "Bounded defensive security module with attestation, authorised targets, MAX_PERMITTED_TIER = simulated_exploit and recorded refusals.",
      ),
      ev(
        "e.seed.diamond-iface.doctrine",
        "src/modules/diamond/DOCTRINE.md",
        "Declares the bounded ceiling and categorical refusals in repository evidence.",
      ),
      ev(
        "e.seed.diamond-iface.receipt",
        "src/modules/provenance/seeds.ts#PROM-DIAMOND-IFACE-2026-09-09",
        "Human-authored corrective receipt authorising this identity.",
        "declared",
      ),
      ev(
        "e.seed.diamond-iface.import",
        "docs/provenance/atlas-source-manifest.json",
        "Bounded source transfer from Atlas commit 5a1c032e815b9a461cea79d0148fc37d863e2ad0, all 51 file hashes verified on import.",
      ),
    ],
    standing: "established",
    runtimeCeiling: "bounded_implementation",
    observedImplementation: declared("src/modules/diamond/", {
      source: "src/modules/diamond/",
      confidence: "observed",
      at: "2026-09-10",
    }),
    alignment: "aligned_implemented",
    predecessor: absent(
      "not-yet-declared",
      "Descends from the 2026-08-08 Diamond security seed, which remains preserved as history rather than as a distinct register identity.",
    ),
    successor: declared("seed.diamond-runtime-expansion", {
      source: "src/modules/provenance/seeds.ts#PROM-DIAMOND-IFACE-2026-09-09",
      confidence: "declared",
      at: "2026-09-09",
    }),
    transitionReceipt: declared("PROM-DIAMOND-IFACE-2026-09-09", {
      source: "src/modules/provenance/seeds.ts",
      confidence: "observed",
      at: "2026-09-09",
    }),
    notes:
      "Established: the bounded implementation exists under src/modules/diamond/ with its ceiling and refusals intact. Standing carried unchanged from Atlas; the move to a standalone repository is an import event, not a promotion.",
  },
];

export function seedById(id: string): SeedRecord | undefined {
  return SEED_REGISTER.find((s) => s.id === id);
}

export type PromotionScope =
  | "rendered_interface_only"
  | "bounded_actionable_interface"
  | "identity_correction";

export interface SeedPromotionReceipt {
  id: string;
  seedId: string;
  decidedAt: string;
  decisionActor: string;
  continuingSteward: string;
  source: string;
  scope: PromotionScope;
  withheld: string[];
  statement: string;
  corrects?: string;
}

export const SEED_PROMOTION_RECEIPTS: readonly SeedPromotionReceipt[] = [
  {
    id: "PROM-DIAMOND-2026-09-08",
    seedId: "seed.diamond-runtime-expansion",
    decidedAt: "2026-09-08",
    decisionActor: "Jarrod Cobb",
    continuingSteward: "Endless Technologies",
    source: "User-authored authorisation, 2026-09-08 09:47 UTC",
    scope: "bounded_actionable_interface",
    withheld: [
      "Commercial authority",
      "Expansion beyond the existing defensive security boundary",
      "Threshold Guardian runtime authority",
      "Any probe tier above the existing MAX_PERMITTED_TIER",
    ],
    statement:
      "Diamond is promoted from deferred seed to an actionable interface within Atlas, at its existing bounded defensive scope. Attestation, authorised targets and recorded refusals remain unchanged.",
  },
  {
    id: "PROM-DIAMOND-IFACE-2026-09-09",
    seedId: "seed.diamond-bounded-interface",
    decidedAt: "2026-09-09",
    decisionActor: "Jarrod Cobb",
    continuingSteward: "Endless Technologies",
    source: "User-authored correction, 2026-09-09 01:03 UTC",
    scope: "identity_correction",
    corrects: "PROM-DIAMOND-2026-09-08",
    withheld: [
      "Runtime expansion of Diamond beyond its existing bounded defensive scope",
      "Commercial authority",
      "Threshold Guardian runtime authority",
      "New permission, spending or agentic authority of any kind",
      "Any probe tier above the existing MAX_PERMITTED_TIER",
    ],
    statement:
      "The bounded Diamond interface is authorised preview functionality and is recorded under its own identity, seed.diamond-bounded-interface. The earlier receipt PROM-DIAMOND-2026-09-08 is preserved unedited as history; it is re-attributed in scope, not deleted. seed.diamond-runtime-expansion returns to deferred standing with no runtime authorisation.",
  },
];

export function promotionsForSeed(seedId: string): SeedPromotionReceipt[] {
  return SEED_PROMOTION_RECEIPTS.filter((r) => r.seedId === seedId);
}

export function correctingReceipt(receiptId: string): SeedPromotionReceipt | undefined {
  return SEED_PROMOTION_RECEIPTS.find((r) => r.corrects === receiptId);
}
