import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from stl import GRADES, Grant, Snapshot, observe


class ObservationTests(unittest.TestCase):
    def setUp(self):
        start = datetime(2026, 12, 6, tzinfo=timezone.utc)
        grant = Grant("atlas", tuple(GRADES), start, start + timedelta(hours=1), False)
        self.s = Snapshot("read_result", "atlas", start, True, grant, "receipt-1",
                          True, True, False, True, True)

    def test_nine_grades_and_replay(self):
        expected = ("E", "D", "C", "B", "A", "A+", "S", "SS", "SSS")
        for operation, grade in zip(GRADES, expected, strict=True):
            s = replace(self.s, operation=operation)
            self.assertEqual(observe(s).grade, grade)
            self.assertEqual(observe(s), observe(s))
            self.assertEqual(observe(s).blockers, ())

    def test_owner_review_required_with_valid_grant(self):
        self.assertEqual(observe(replace(self.s, operation="promote_baseline")).required_review, "owner")
        self.assertEqual(observe(replace(self.s, operation="cross_domain_adoption")).required_review,
                         "all_affected_owners")

    def test_holds_and_unknowns_survive_low_grade(self):
        result = observe(replace(self.s, platform_clear=False, peer_clear=None, explicit_hold=True))
        self.assertEqual(result.grade, "E")
        self.assertEqual(result.blockers, ("platform_hold", "peer_unknown", "explicit_hold"))

    def test_scope_revocation_and_expiry(self):
        grant = replace(self.s.grant, revoked=True, target="other")
        result = observe(replace(self.s, observed_at=grant.expires, grant=grant))
        self.assertEqual(result.blockers, ("grant_inactive", "outside_grant_scope", "outside_grant_window"))
        for t in (grant.starts - timedelta(seconds=1), grant.starts.replace(tzinfo=None)):
            self.assertIn("outside_grant_window", observe(replace(self.s, observed_at=t)).blockers)
        self.assertIn("outside_grant_scope", observe(replace(self.s, grant=replace(grant, operations=()))).blockers)

    def test_absent_evidence_and_unknown_operation(self):
        result = observe(replace(self.s, operation="arbitrary", target="", grant=None, evidence_ref=" "))
        self.assertIsNone(result.grade)
        self.assertEqual(result.blockers, ("unknown_operation", "target_unconfirmed", "missing_evidence", "missing_grant"))

    def test_claimed_low_risk_needs_evidence(self):
        for op, field, reason in (("isolated_check", "isolation_verified", "isolation_unconfirmed"),
                                  ("delegated_change", "reversible", "reversibility_unconfirmed")):
            self.assertIn(reason, observe(replace(self.s, operation=op, **{field: None})).blockers)


if __name__ == "__main__":
    unittest.main()
