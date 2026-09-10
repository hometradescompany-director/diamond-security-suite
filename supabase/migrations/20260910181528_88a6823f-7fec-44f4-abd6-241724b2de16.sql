-- ============================================================
-- Diamond Security Suite — Phase 1 authority core
-- ============================================================

CREATE TYPE public.app_role AS ENUM ('owner','security_approver','operator','auditor');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read roles" ON public.user_roles FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.can_approve(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id,'security_approver') OR public.has_role(_user_id,'owner')
$$;

-- ---------- append-only enforcement (below the application layer) ----------
CREATE OR REPLACE FUNCTION public.reject_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'append_only_violation: % on % is rejected; this record class is append-only', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END;
$$;

-- ---------- authority policy ----------
CREATE TABLE public.authority_policy (
  id text PRIMARY KEY,
  single_owner_bootstrap boolean NOT NULL DEFAULT false,
  recorded_reason text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.authority_policy TO authenticated;
GRANT ALL ON public.authority_policy TO service_role;
ALTER TABLE public.authority_policy ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read authority policy" ON public.authority_policy FOR SELECT TO authenticated USING (true);
INSERT INTO public.authority_policy (id, single_owner_bootstrap, recorded_reason)
VALUES ('default', false, 'Fail closed by default: self-approval is not permitted until an owner explicitly records a single-owner bootstrap policy.');

-- ---------- authorised targets ----------
CREATE TYPE public.target_status AS ENUM
  ('unknown','claimed','pending','accepted','expired','revoked','contradictory','provenance_lost');
CREATE TYPE public.target_environment AS ENUM ('local','synthetic','development','staging','production','unknown');
CREATE TYPE public.target_kind AS ENUM ('repository','package','service','hostname','local_environment','network_range','account');

CREATE TABLE public.authorised_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  kind public.target_kind NOT NULL,
  exact_identifier text NOT NULL,
  responsible_party text NOT NULL,
  authorisation_evidence text NOT NULL,
  permitted_operations text[] NOT NULL DEFAULT '{}',
  prohibited_operations text[] NOT NULL DEFAULT '{}',
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  rate_limit_per_hour integer NOT NULL DEFAULT 12,
  environment public.target_environment NOT NULL DEFAULT 'unknown',
  status public.target_status NOT NULL DEFAULT 'claimed',
  provenance text NOT NULL,
  claimed_by uuid NOT NULL,
  approved_by uuid,
  approved_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, exact_identifier)
);
GRANT SELECT, INSERT, UPDATE ON public.authorised_targets TO authenticated;
GRANT ALL ON public.authorised_targets TO service_role;
ALTER TABLE public.authorised_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read targets" ON public.authorised_targets FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can claim targets" ON public.authorised_targets FOR INSERT TO authenticated
  WITH CHECK (claimed_by = auth.uid() AND status = 'claimed');
CREATE POLICY "approvers can change target standing" ON public.authorised_targets FOR UPDATE TO authenticated
  USING (public.can_approve(auth.uid())) WITH CHECK (public.can_approve(auth.uid()));

-- a claim is never an authorisation
CREATE OR REPLACE FUNCTION public.guard_target_standing()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE bootstrap boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'claimed' THEN
      RAISE EXCEPTION 'claim_is_not_authorisation: a new target enters the register as claimed, never as %', NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status = 'accepted' AND OLD.status <> 'accepted' THEN
    SELECT single_owner_bootstrap INTO bootstrap FROM public.authority_policy WHERE id = 'default';
    IF NEW.approved_by IS NULL THEN
      RAISE EXCEPTION 'approver_required: acceptance must name an approver' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.approved_by = NEW.claimed_by AND COALESCE(bootstrap,false) = false THEN
      RAISE EXCEPTION 'self_approval_refused: the claimant may not approve their own target without a recorded single-owner bootstrap policy'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.expires_at <= now() THEN
      RAISE EXCEPTION 'expired_authorisation: an authorisation may not be accepted already expired' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF OLD.status = 'revoked' AND NEW.status <> 'revoked' THEN
    RAISE EXCEPTION 'revocation_is_final: a revoked target must be re-registered, not resurrected' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_target_standing BEFORE INSERT OR UPDATE ON public.authorised_targets
  FOR EACH ROW EXECUTE FUNCTION public.guard_target_standing();

-- ---------- authorisation decisions (append-only) ----------
CREATE TYPE public.authorisation_decision_kind AS ENUM ('claimed','approved','rejected','expired','revoked','contradiction_recorded');

CREATE TABLE public.authorisation_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid NOT NULL REFERENCES public.authorised_targets(id) ON DELETE RESTRICT,
  decision public.authorisation_decision_kind NOT NULL,
  actor_user_id uuid NOT NULL,
  evidence text NOT NULL,
  receipt_id text NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.authorisation_decisions TO authenticated;
GRANT SELECT, INSERT ON public.authorisation_decisions TO service_role;
ALTER TABLE public.authorisation_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read decisions" ON public.authorisation_decisions FOR SELECT TO authenticated USING (true);
CREATE POLICY "actors can append decisions" ON public.authorisation_decisions FOR INSERT TO authenticated
  WITH CHECK (actor_user_id = auth.uid());
CREATE TRIGGER authorisation_decisions_append_only BEFORE UPDATE OR DELETE ON public.authorisation_decisions
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- audit (append-only) ----------
CREATE TABLE public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_kind text NOT NULL,
  actor_user_id uuid,
  subject text NOT NULL,
  decision text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_events TO authenticated;
GRANT SELECT, INSERT ON public.audit_events TO service_role;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read audit" ON public.audit_events FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append audit" ON public.audit_events FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER audit_events_append_only BEFORE UPDATE OR DELETE ON public.audit_events
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- command broker invocations (append-only) ----------
CREATE TABLE public.broker_invocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id text NOT NULL,
  target_id uuid REFERENCES public.authorised_targets(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL,
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
  outcome text NOT NULL,
  refusal_reason text,
  duration_ms integer NOT NULL DEFAULT 0,
  output_bytes integer NOT NULL DEFAULT 0,
  invoked_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.broker_invocations TO authenticated;
GRANT SELECT, INSERT ON public.broker_invocations TO service_role;
ALTER TABLE public.broker_invocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read invocations" ON public.broker_invocations FOR SELECT TO authenticated USING (true);
CREATE POLICY "actors can append invocations" ON public.broker_invocations FOR INSERT TO authenticated
  WITH CHECK (actor_user_id = auth.uid());
CREATE TRIGGER broker_invocations_append_only BEFORE UPDATE OR DELETE ON public.broker_invocations
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- findings and evidence ----------
CREATE TABLE public.security_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid REFERENCES public.authorised_targets(id) ON DELETE RESTRICT,
  title text NOT NULL,
  standing text NOT NULL DEFAULT 'observation',
  severity text NOT NULL DEFAULT 'info',
  confidence numeric NOT NULL DEFAULT 0.3,
  observation text NOT NULL,
  remediation text NOT NULL DEFAULT '',
  provenance text NOT NULL,
  contradiction text,
  remediation_state text NOT NULL DEFAULT 'none',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.security_findings TO authenticated;
GRANT ALL ON public.security_findings TO service_role;
ALTER TABLE public.security_findings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read findings" ON public.security_findings FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can add findings" ON public.security_findings FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "signed in can update findings" ON public.security_findings FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.evidence_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id uuid REFERENCES public.security_findings(id) ON DELETE RESTRICT,
  evidence_kind text NOT NULL,
  content_hash text,
  source text NOT NULL,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
GRANT SELECT, INSERT ON public.evidence_records TO authenticated;
GRANT SELECT, INSERT ON public.evidence_records TO service_role;
ALTER TABLE public.evidence_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read evidence" ON public.evidence_records FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append evidence" ON public.evidence_records FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER evidence_records_append_only BEFORE UPDATE OR DELETE ON public.evidence_records
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

CREATE TABLE public.typed_absences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  absence_kind text NOT NULL,
  note text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.typed_absences TO authenticated;
GRANT SELECT, INSERT ON public.typed_absences TO service_role;
ALTER TABLE public.typed_absences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read absences" ON public.typed_absences FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append absences" ON public.typed_absences FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER typed_absences_append_only BEFORE UPDATE OR DELETE ON public.typed_absences
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- tiers and simulation ----------
CREATE TABLE public.capability_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  side text NOT NULL CHECK (side IN ('sword','shield')),
  tier_key text NOT NULL,
  tier_rank integer NOT NULL,
  label text NOT NULL,
  description text NOT NULL,
  UNIQUE (side, tier_key)
);
GRANT SELECT ON public.capability_tiers TO authenticated;
GRANT ALL ON public.capability_tiers TO service_role;
ALTER TABLE public.capability_tiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read tiers" ON public.capability_tiers FOR SELECT TO authenticated USING (true);

CREATE TABLE public.simulation_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hypothesis text NOT NULL,
  target_model text NOT NULL,
  simulated_technique text NOT NULL,
  expected_shield_control text NOT NULL,
  fixture_kind text NOT NULL,
  containment_requirements text[] NOT NULL DEFAULT '{}',
  severity text NOT NULL DEFAULT 'low',
  confidence numeric NOT NULL DEFAULT 0.3,
  source_references text[] NOT NULL DEFAULT '{}',
  sword_tier_rank integer NOT NULL DEFAULT 0,
  approval_state text NOT NULL DEFAULT 'proposed',
  execution_state text NOT NULL DEFAULT 'not_started',
  quarantine_reason text,
  proposed_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.simulation_proposals TO authenticated;
GRANT ALL ON public.simulation_proposals TO service_role;
ALTER TABLE public.simulation_proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read proposals" ON public.simulation_proposals FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can add proposals" ON public.simulation_proposals FOR INSERT TO authenticated WITH CHECK (proposed_by = auth.uid());
CREATE POLICY "approvers can update proposals" ON public.simulation_proposals FOR UPDATE TO authenticated
  USING (public.can_approve(auth.uid())) WITH CHECK (public.can_approve(auth.uid()));

CREATE TABLE public.simulation_environments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid REFERENCES public.simulation_proposals(id) ON DELETE RESTRICT,
  descriptor text NOT NULL,
  disposable boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  destroyed_at timestamptz,
  cleanup_verified boolean NOT NULL DEFAULT false
);
GRANT SELECT, INSERT, UPDATE ON public.simulation_environments TO authenticated;
GRANT ALL ON public.simulation_environments TO service_role;
ALTER TABLE public.simulation_environments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read environments" ON public.simulation_environments FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can manage environments" ON public.simulation_environments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "signed in can close environments" ON public.simulation_environments FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.sword_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid REFERENCES public.simulation_proposals(id) ON DELETE RESTRICT,
  representation text NOT NULL CHECK (representation IN ('abstract_graph','inert_fixture','payload_description','mutation_strategy','mocked_outcome')),
  summary text NOT NULL,
  deployable boolean NOT NULL DEFAULT false CHECK (deployable = false),
  tier_rank integer NOT NULL DEFAULT 0,
  retained boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.sword_artifacts TO authenticated;
GRANT SELECT, INSERT ON public.sword_artifacts TO service_role;
ALTER TABLE public.sword_artifacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read sword artifacts" ON public.sword_artifacts FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append sword artifacts" ON public.sword_artifacts FOR INSERT TO authenticated WITH CHECK (true);

CREATE TABLE public.shield_controls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  control_key text NOT NULL UNIQUE,
  label text NOT NULL,
  description text NOT NULL,
  tier_rank integer NOT NULL DEFAULT 0,
  evaluation_state text NOT NULL DEFAULT 'declared',
  regression_state text NOT NULL DEFAULT 'unknown',
  release_eligible boolean NOT NULL DEFAULT false,
  evidence text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.shield_controls TO authenticated;
GRANT ALL ON public.shield_controls TO service_role;
ALTER TABLE public.shield_controls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read shield controls" ON public.shield_controls FOR SELECT TO authenticated USING (true);
CREATE POLICY "approvers can manage shield controls" ON public.shield_controls FOR INSERT TO authenticated WITH CHECK (public.can_approve(auth.uid()));
CREATE POLICY "approvers can update shield controls" ON public.shield_controls FOR UPDATE TO authenticated
  USING (public.can_approve(auth.uid())) WITH CHECK (public.can_approve(auth.uid()));

CREATE TABLE public.tier_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid REFERENCES public.simulation_proposals(id) ON DELETE RESTRICT,
  strongest_sword_rank integer NOT NULL,
  accepted_shield_rank integer NOT NULL,
  verdict text NOT NULL,
  reason text NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.tier_comparisons TO authenticated;
GRANT SELECT, INSERT ON public.tier_comparisons TO service_role;
ALTER TABLE public.tier_comparisons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read tier comparisons" ON public.tier_comparisons FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append tier comparisons" ON public.tier_comparisons FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER tier_comparisons_append_only BEFORE UPDATE OR DELETE ON public.tier_comparisons
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- receipts (append-only) ----------
CREATE TABLE public.receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_kind text NOT NULL CHECK (receipt_kind IN ('scan','simulation','containment','federation','daily_intelligence','release','import')),
  receipt_ref text NOT NULL,
  subject text NOT NULL,
  outcome text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  content_hash text,
  issued_by uuid,
  issued_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.receipts TO authenticated;
GRANT SELECT, INSERT ON public.receipts TO service_role;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read receipts" ON public.receipts FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append receipts" ON public.receipts FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER receipts_append_only BEFORE UPDATE OR DELETE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- dependency / advisory intelligence ----------
CREATE TABLE public.advisory_retrievals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  request_url text NOT NULL,
  ecosystem text,
  package_name text,
  package_version text,
  outcome text NOT NULL,
  response_hash text,
  unavailability_kind text,
  retrieved_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.advisory_retrievals TO authenticated;
GRANT SELECT, INSERT ON public.advisory_retrievals TO service_role;
ALTER TABLE public.advisory_retrievals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read retrievals" ON public.advisory_retrievals FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append retrievals" ON public.advisory_retrievals FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER advisory_retrievals_append_only BEFORE UPDATE OR DELETE ON public.advisory_retrievals
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

CREATE TABLE public.dependency_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid REFERENCES public.authorised_targets(id) ON DELETE RESTRICT,
  ecosystem text NOT NULL,
  package_name text NOT NULL,
  package_version text NOT NULL,
  manifest_path text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.dependency_observations TO authenticated;
GRANT SELECT, INSERT ON public.dependency_observations TO service_role;
ALTER TABLE public.dependency_observations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read dependency observations" ON public.dependency_observations FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append dependency observations" ON public.dependency_observations FOR INSERT TO authenticated WITH CHECK (true);

CREATE TABLE public.vulnerability_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  retrieval_id uuid REFERENCES public.advisory_retrievals(id) ON DELETE RESTRICT,
  advisory_id text NOT NULL,
  summary text NOT NULL,
  severity text NOT NULL DEFAULT 'unknown',
  ecosystem text NOT NULL,
  package_name text NOT NULL,
  affected_version text NOT NULL,
  fixed_version text,
  references_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  observed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.vulnerability_observations TO authenticated;
GRANT SELECT, INSERT ON public.vulnerability_observations TO service_role;
ALTER TABLE public.vulnerability_observations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read vulnerability observations" ON public.vulnerability_observations FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append vulnerability observations" ON public.vulnerability_observations FOR INSERT TO authenticated WITH CHECK (true);

CREATE TABLE public.daily_intelligence_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_kind text NOT NULL DEFAULT 'manual',
  state text NOT NULL DEFAULT 'started',
  targets_considered integer NOT NULL DEFAULT 0,
  dependencies_observed integer NOT NULL DEFAULT 0,
  advisories_retrieved integer NOT NULL DEFAULT 0,
  findings_created integer NOT NULL DEFAULT 0,
  failure_reason text,
  started_by uuid,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.daily_intelligence_runs TO authenticated;
GRANT ALL ON public.daily_intelligence_runs TO service_role;
ALTER TABLE public.daily_intelligence_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read daily runs" ON public.daily_intelligence_runs FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can start daily runs" ON public.daily_intelligence_runs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "signed in can close daily runs" ON public.daily_intelligence_runs FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- a run may only be marked complete with a recorded completion time
CREATE OR REPLACE FUNCTION public.guard_daily_run_completion()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.state = 'completed' AND NEW.completed_at IS NULL THEN
    RAISE EXCEPTION 'silent_completion_refused: a daily run cannot be marked complete without a completion time'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.state = 'failed' AND COALESCE(NEW.failure_reason,'') = '' THEN
    RAISE EXCEPTION 'untyped_failure_refused: a failed daily run must record why' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_daily_run_completion BEFORE INSERT OR UPDATE ON public.daily_intelligence_runs
  FOR EACH ROW EXECUTE FUNCTION public.guard_daily_run_completion();

-- ---------- provenance ----------
CREATE TABLE public.provenance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id text NOT NULL,
  source_project text NOT NULL,
  source_commit text,
  source_paths text[] NOT NULL DEFAULT '{}',
  original_standing text NOT NULL,
  current_standing text NOT NULL,
  supersedes text,
  content_hash text,
  absence_kind text,
  transformation_notes text NOT NULL DEFAULT '',
  recorded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.provenance_records TO authenticated;
GRANT SELECT, INSERT ON public.provenance_records TO service_role;
ALTER TABLE public.provenance_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can read provenance" ON public.provenance_records FOR SELECT TO authenticated USING (true);
CREATE POLICY "signed in can append provenance" ON public.provenance_records FOR INSERT TO authenticated WITH CHECK (true);
CREATE TRIGGER provenance_records_append_only BEFORE UPDATE OR DELETE ON public.provenance_records
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- ---------- seeded constitutional data ----------
INSERT INTO public.capability_tiers (side, tier_key, tier_rank, label, description) VALUES
 ('sword','abstract_description',0,'Abstract description','A weakness class described in prose only. Nothing executable exists.'),
 ('sword','inert_fixture',1,'Inert fixture','A harmless, non-executing fixture such as an EICAR test string.'),
 ('sword','malformed_input',2,'Malformed input','Property-based or mutated input against a synthetic local service.'),
 ('sword','simulated_technique',3,'Simulated technique','A modelled technique with a mocked outcome. Never executed against a real system.'),
 ('shield','declared_control',0,'Declared control','A control that is written down but not evaluated.'),
 ('shield','validated_control',1,'Validated control','A control with a passing test against a known input.'),
 ('shield','adversarially_tested',2,'Adversarially tested','A control that has held against a bounded adversarial fixture.'),
 ('shield','regression_guarded',3,'Regression guarded','Adversarially tested plus an automated regression that fails the build.'),
 ('shield','proven_invariant',4,'Proven invariant','An invariant enforced below the application layer and covered by tests.');

INSERT INTO public.shield_controls (control_key, label, description, tier_rank, evaluation_state, regression_state, release_eligible, evidence) VALUES
 ('authorisation_fail_closed','Authorisation fails closed','Unknown, claimed, pending, expired, contradictory, revoked and provenance-lost targets are unreachable.',4,'evaluated','guarded',true,'src/modules/identity-and-authorisation, tests/invariants/authorisation.test.ts, database trigger guard_target_standing'),
 ('no_self_approval','No self-authorisation','A claimant cannot approve their own target without a recorded single-owner bootstrap policy.',4,'evaluated','guarded',true,'database trigger guard_target_standing, tests/invariants/authorisation.test.ts'),
 ('no_arbitrary_commands','No arbitrary command execution','Only fixed, typed, validated operations can enter the command broker.',4,'evaluated','guarded',true,'src/modules/command-broker, tests/invariants/command-broker.test.ts'),
 ('append_only_evidence','Append-only evidence','Audit, receipt, decision and evidence records reject edits and deletions at the database level.',4,'evaluated','guarded',true,'database trigger reject_mutation, tests/containment/append-only.test.ts'),
 ('tier_gate','Shield exceeds sword by one tier','A simulation cycle is accepted only when the shield tier exceeds the strongest retained sword tier.',4,'evaluated','guarded',true,'src/modules/tier-gate, tests/invariants/tier-gate.test.ts'),
 ('non_deployable_fixtures','Non-deployable fixtures','Sword artifacts are abstract or inert and cannot be exported as deployable payloads.',3,'evaluated','guarded',true,'src/modules/sword-laboratory, tests/invariants/sword-artifacts.test.ts');

INSERT INTO public.provenance_records
 (subject_id, source_project, source_commit, source_paths, original_standing, current_standing, supersedes, content_hash, absence_kind, transformation_notes)
VALUES
 ('seed.diamond-bounded-interface','Atlas Project','5a1c032e815b9a461cea79d0148fc37d863e2ad0',
  ARRAY['src/modules/diamond/','src/modules/holonarchy/seeds/','src/modules/software/federation.ts'],
  'established','established','PROM-DIAMOND-2026-09-08',
  'manifest:diamond-security-suite-atlas-export/SOURCE-MANIFEST.json', NULL,
  'Imported into a standalone repository. All 51 manifest SHA-256 hashes verified before import. Atlas-bound server, route and stewardship files were not transferred; bounded standalone equivalents were written instead. Standing carried unchanged.'),
 ('seed.diamond-runtime-expansion','Atlas Project','5a1c032e815b9a461cea79d0148fc37d863e2ad0',
  ARRAY['src/modules/holonarchy/seeds/register.ts'],
  'deferred','deferred', NULL, NULL, NULL,
  'Copied as a record only. Import is not promotion: runtime ceiling remains no_runtime.'),
 ('atlas.export.capture_timestamp','Atlas Project','5a1c032e815b9a461cea79d0148fc37d863e2ad0',
  ARRAY['SOURCE-MANIFEST.json'],'unknown','unknown',NULL,NULL,'not-locatable',
  'The export records capturedDate 2026-09-10 but exactCaptureTimestamp "not_recorded". The precise capture instant is a typed absence, not a fabricated timestamp.');

INSERT INTO public.typed_absences (subject, absence_kind, note) VALUES
 ('Atlas export exact capture timestamp','not-locatable','SOURCE-MANIFEST.json records exactCaptureTimestamp as "not_recorded".'),
 ('Container-level network egress isolation','deliberately-withheld','Phase 1 provides broker-enforced application containment only. Infrastructure-level egress isolation is not demonstrated and is therefore not claimed.'),
 ('Live recurring daily intelligence schedule','not-yet-declared','The scheduler interface, job definition and manual runner exist. No recurring job is live.');

INSERT INTO public.receipts (receipt_kind, receipt_ref, subject, outcome, detail, content_hash)
VALUES ('import','IMP-DIAMOND-ATLAS-2026-09-10','Diamond bounded source transfer from Atlas','imported_standing_preserved',
 jsonb_build_object(
   'sourceCommit','5a1c032e815b9a461cea79d0148fc37d863e2ad0',
   'fileCount',51,
   'hashesVerified',51,
   'establishedSeed','seed.diamond-bounded-interface',
   'deferredSeed','seed.diamond-runtime-expansion'),
 'manifest-verified');