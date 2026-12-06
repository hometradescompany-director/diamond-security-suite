"""Observation-only STL policy. Inputs are snapshots supplied by a trusted adapter."""
from dataclasses import dataclass
from datetime import datetime
from types import MappingProxyType

POLICY = "stl-observe/v1"
GRADES = MappingProxyType({
    "read_result": "E",
    "derive_observation": "D",
    "isolated_check": "C",
    "delegated_change": "B",
    "promote_baseline": "A",
    "cross_domain_adoption": "A+",
    "change_enforcement": "S",
    "change_trust_root": "SS",
    "change_appointing_authority": "SSS",
})


@dataclass(frozen=True)
class Grant:
    target: str
    operations: tuple[str, ...]
    starts: datetime
    expires: datetime
    revoked: bool


@dataclass(frozen=True)
class Snapshot:
    operation: str
    target: str
    observed_at: datetime
    accepted_target: bool | None
    grant: Grant | None
    evidence_ref: str
    platform_clear: bool | None
    peer_clear: bool | None
    explicit_hold: bool | None
    isolation_verified: bool | None = None
    reversible: bool | None = None


@dataclass(frozen=True)
class Observation:
    policy: str
    grade: str | None
    required_review: str
    blockers: tuple[str, ...]


def observe(s: Snapshot) -> Observation:
    """Replay a snapshot. The return type has no executable or approval capability."""
    grade = GRADES.get(s.operation)
    reviews = {"A": "owner", "A+": "all_affected_owners", "S": "policy_authority",
               "SS": "trust_authority", "SSS": "appointing_authority"}
    review = reviews.get(grade, "standing_delegation") if grade else "unclassified"
    blockers = []
    if grade is None:
        blockers.append("unknown_operation")
    if not s.target.strip() or s.accepted_target is not True:
        blockers.append("target_unconfirmed")
    if not s.evidence_ref.strip():
        blockers.append("missing_evidence")
    g = s.grant
    if g is None:
        blockers.append("missing_grant")
    else:
        if g.revoked is not False:
            blockers.append("grant_inactive")
        if g.target != s.target or s.operation not in g.operations:
            blockers.append("outside_grant_scope")
        times = (g.starts, s.observed_at, g.expires)
        if any(t.utcoffset() is None for t in times) or not g.starts <= s.observed_at < g.expires:
            blockers.append("outside_grant_window")
    for label, value in (("platform", s.platform_clear), ("peer", s.peer_clear)):
        if value is not True:
            blockers.append(label + ("_hold" if value is False else "_unknown"))
    if s.explicit_hold is not False:
        blockers.append("explicit_hold" if s.explicit_hold is True else "hold_state_unknown")
    if grade == "C" and s.isolation_verified is not True:
        blockers.append("isolation_unconfirmed")
    if grade == "B" and s.reversible is not True:
        blockers.append("reversibility_unconfirmed")
    return Observation(POLICY, grade, review, tuple(blockers))
