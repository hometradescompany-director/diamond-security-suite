import { describe, expect, it } from "vitest";
import {
  projectShieldRoster, reviewShieldNomination, SHIELD_RANKS, SHIELD_FORMATIONS,
  type ShieldCompetencyEvidence,
} from "../lib/shield-ranks";
import { DIAMOND_ACTION_MATRIX, permitsDiamondAction, permitsTierApproval } from "../lib/roles";

const subjectRef = "identity:synthetic:learner";
const evidence = (count: number): ShieldCompetencyEvidence[] =>
  SHIELD_RANKS.slice(0,count).map((r,i) => ({
    competency:r.competency, formation:"identity-access", subjectRef,
    reviewerRef:"identity:synthetic:reviewer", evidenceRef:`fixture:receipt:${i}`, sha256:String(i+1).repeat(64),
  }));
const nomination = (items: unknown[], rank = "general") => ({
  subjectRef, formation:"identity-access", rank, evidence:items,
});

describe("Shieldwall competency templates (not permissions)", () => {
  it("populates deterministic six-rank, eight-formation vacant templates", () => {
    const rows = projectShieldRoster();
    expect(SHIELD_RANKS).toHaveLength(6);
    expect(SHIELD_FORMATIONS).toHaveLength(8);
    expect(rows).toHaveLength(48);
    expect(new Set(rows.map(r=>r.id)).size).toBe(48);
    expect(rows).toEqual(projectShieldRoster());
    expect(rows.every(r=>r.subjectRef===null && r.grantsAuthority===false && r.standing==="vacant-template")).toBe(true);
  });
  it("returns only existing catalogue references (pin verified separately against source)", () => {
    const refs = new Set(projectShieldRoster().flatMap(r=>r.catalogueRefs));
    expect([...refs].sort()).toEqual(["advisory.lookup","inventory.dependencies","posture.record_observation","signature.scan_text"]);
  });
  it("requires every previous competency, not title or seniority alone", () => {
    const rows = projectShieldRoster().filter(s=>s.formation==="identity-access");
    expect(rows.map(s=>s.requiredCompetencies.length)).toEqual([1,2,3,4,5,6]);
    expect(reviewShieldNomination(nomination(evidence(1)))).toMatchObject({standing:"ineligible_for_review",grantsAuthority:false});
  });
  it("only makes a complete nomination structurally reviewable, never promoted", () => {
    expect(reviewShieldNomination(nomination(evidence(6)))).toEqual({
      standing:"structurally_reviewable",requiredIndependentVerification:true,grantsAuthority:false,
    });
  });
  it("refuses self-review, wrong formation and wrong subject", () => {
    const rows=evidence(6);
    for(const change of [{reviewerRef:subjectRef.toUpperCase()},{formation:"data-protection"},{subjectRef:"identity:other"}]){
      expect(reviewShieldNomination(nomination([{...rows[0],...change},...rows.slice(1)]))).toMatchObject({standing:"ineligible_for_review"});
    }
  });
  it("refuses duplicate evidence refs or hashes", () => {
    const rows=evidence(6);
    expect(reviewShieldNomination(nomination([rows[0],{...rows[1],evidenceRef:rows[0].evidenceRef},...rows.slice(2)]))).toMatchObject({standing:"ineligible_for_review"});
    expect(reviewShieldNomination(nomination([rows[0],{...rows[1],sha256:rows[0].sha256},...rows.slice(2)]))).toMatchObject({standing:"ineligible_for_review"});
  });
  it("fails closed for malformed, unknown, oversized and non-hex inputs", () => {
    for(const n of [null,{},[],nomination([null]),nomination(evidence(6),"king"),nomination([...evidence(6),...evidence(6)]),nomination([{...evidence(1)[0],sha256:"bad"}],"watcher")]){
      expect(reviewShieldNomination(n)).toMatchObject({standing:"ineligible_for_review",grantsAuthority:false});
    }
  });
  it("cannot create a permission by naming any rank or full seat ID", () => {
    const labels=SHIELD_RANKS.flatMap(r=>[r.id,r.title]);
    const ids=projectShieldRoster().map(r=>r.id);
    for(const policy of DIAMOND_ACTION_MATRIX) {
      expect(permitsDiamondAction(policy.action,[...labels,...ids]).allowed).toBe(false);
    }
    expect(permitsTierApproval("simulated_exploit",["general"]).allowed).toBe(false);
  });
  it("preserves the original stop asymmetry and owner approval gate", () => {
    expect(permitsDiamondAction("diamond.emergency_stop.engage",["apprentice"]).allowed).toBe(true);
    expect(permitsDiamondAction("diamond.emergency_stop.release",["apprentice"]).allowed).toBe(false);
    expect(permitsTierApproval("simulated_exploit",["admin"]).allowed).toBe(false);
    expect(permitsTierApproval("simulated_exploit",["owner"]).allowed).toBe(true);
  });
});
