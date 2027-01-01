/**
 * The authority surface: who may act, on what, and on whose say-so.
 *
 * Every function here runs as the signed-in user with row-level security in
 * force. None of them uses privileged access to shortcut a refusal.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  evaluateApproval,
  effectiveStatus,
  type AuthorisedTarget,
  type TargetStatus,
} from "@/modules/identity-and-authorisation/model";
import { operationIds } from "@/modules/command-broker/operations";
import { projectHistoricalTimeline } from "@/modules/historical-trust/wayback";

type TargetRow = {
  id: string;
  label: string;
  kind: AuthorisedTarget["kind"];
  exact_identifier: string;
  responsible_party: string;
  authorisation_evidence: string;
  permitted_operations: string[];
  prohibited_operations: string[];
  starts_at: string;
  expires_at: string;
  rate_limit_per_hour: number;
  environment: AuthorisedTarget["environment"];
  status: TargetStatus;
  provenance: string;
  claimed_by: string;
  approved_by: string | null;
};

export function rowToTarget(row: TargetRow): AuthorisedTarget {
  return {
    id: row.id,
    label: row.label,
    kind: row.kind,
    exactIdentifier: row.exact_identifier,
    responsibleParty: row.responsible_party,
    authorisationEvidence: row.authorisation_evidence,
    permittedOperations: row.permitted_operations ?? [],
    prohibitedOperations: row.prohibited_operations ?? [],
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    rateLimitPerHour: row.rate_limit_per_hour,
    environment: row.environment,
    status: row.status,
    provenance: row.provenance,
    claimedBy: row.claimed_by,
    approvedBy: row.approved_by,
  };
}

export const getAuthorityContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [roles, policy, targets] = await Promise.all([
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
      context.supabase.from("authority_policy").select("*").eq("id", "default").maybeSingle(),
      context.supabase.from("authorised_targets").select("*").order("created_at", { ascending: false }),
    ]);

    const now = new Date();
    const roleList = (roles.data ?? []).map((row) => row.role as string);
    return {
      userId: context.userId,
      roles: roleList,
      canApprove: roleList.includes("security_approver") || roleList.includes("owner"),
      singleOwnerBootstrap: policy.data?.single_owner_bootstrap ?? false,
      bootstrapReason: policy.data?.recorded_reason ?? "",
      operations: operationIds(),
      targets: (targets.data ?? []).map((row) => {
        const target = rowToTarget(row as TargetRow);
        return { ...target, effectiveStatus: effectiveStatus(target, now) };
      }),
    };
  });

const claimSchema = z.object({
  label: z.string().min(3).max(160),
  kind: z.enum(["repository", "package", "service", "hostname", "local_environment", "network_range", "account"]),
  exactIdentifier: z.string().min(1).max(300),
  responsibleParty: z.string().min(3).max(200),
  authorisationEvidence: z.string().min(12).max(2000),
  permittedOperations: z.array(z.string()).min(1),
  prohibitedOperations: z.array(z.string()).default([]),
  expiresAt: z.string().min(4),
  environment: z.enum(["local", "synthetic", "development", "staging", "production", "unknown"]),
  rateLimitPerHour: z.number().int().min(1).max(500),
});

export type ClaimTargetInput = z.infer<typeof claimSchema>;

export const claimTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => claimSchema.parse(data))
  .handler(async ({ data, context }) => {
    const permitted = data.permittedOperations.filter((id) => operationIds().includes(id));
    if (permitted.length === 0) {
      return { ok: false as const, reason: "None of the requested operations exist in the fixed catalogue." };
    }

    const { data: inserted, error } = await context.supabase
      .from("authorised_targets")
      .insert({
        label: data.label,
        kind: data.kind,
        exact_identifier: data.exactIdentifier,
        responsible_party: data.responsibleParty,
        authorisation_evidence: data.authorisationEvidence,
        permitted_operations: permitted,
        prohibited_operations: data.prohibitedOperations,
        starts_at: new Date().toISOString(),
        expires_at: new Date(data.expiresAt).toISOString(),
        rate_limit_per_hour: data.rateLimitPerHour,
        environment: data.environment,
        status: "claimed",
        provenance: `claimed in-app by ${context.userId}`,
        claimed_by: context.userId,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      return { ok: false as const, reason: error?.message ?? "The claim was not recorded." };
    }

    const receiptRef = `AUTH-CLAIM-${inserted.id.slice(0, 8)}`;
    await context.supabase.from("authorisation_decisions").insert({
      target_id: inserted.id,
      decision: "claimed",
      actor_user_id: context.userId,
      evidence: data.authorisationEvidence,
      receipt_id: receiptRef,
    });
    await context.supabase.from("audit_events").insert({
      event_kind: "authorisation.claimed",
      actor_user_id: context.userId,
      subject: `${data.kind}:${data.exactIdentifier}`,
      decision: "claimed",
      detail: { receiptRef, permitted },
    });

    return { ok: true as const, targetId: inserted.id, receiptRef, standing: "claimed" as const };
  });

const decisionSchema = z.object({
  targetId: z.string().uuid(),
  decision: z.enum(["approved", "rejected", "revoked"]),
  evidence: z.string().min(12).max(2000),
});

export type DecideTargetInput = z.infer<typeof decisionSchema>;

export const decideTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => decisionSchema.parse(data))
  .handler(async ({ data, context }) => {
    const [{ data: row }, { data: roleRows }, { data: policy }] = await Promise.all([
      context.supabase.from("authorised_targets").select("*").eq("id", data.targetId).maybeSingle(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
      context.supabase.from("authority_policy").select("single_owner_bootstrap").eq("id", "default").maybeSingle(),
    ]);

    if (!row) return { ok: false as const, code: "target_not_registered", reason: "That target is not in the register." };

    const target = rowToTarget(row as TargetRow);
    const roles = (roleRows ?? []).map((r) => r.role as string);
    const canApprove = roles.includes("security_approver") || roles.includes("owner");

    let bootstrapUsed = false;
    let note = "";

    if (data.decision === "approved") {
      const verdict = evaluateApproval({
        claimedBy: target.claimedBy,
        approverUserId: context.userId,
        approverIsApprover: canApprove,
        approvalEvidence: data.evidence,
        expiresAt: target.expiresAt,
        singleOwnerBootstrap: policy?.single_owner_bootstrap ?? false,
        now: new Date(),
      });
      if (!verdict.accepted) {
        await context.supabase.from("audit_events").insert({
          event_kind: "authorisation.approval_refused",
          actor_user_id: context.userId,
          subject: `${target.kind}:${target.exactIdentifier}`,
          decision: verdict.code,
          detail: { reason: verdict.reason },
        });
        return { ok: false as const, code: verdict.code, reason: verdict.reason };
      }
      bootstrapUsed = verdict.bootstrapUsed;
      note = verdict.note;
    } else if (!canApprove) {
      return {
        ok: false as const,
        code: "approver_role_missing",
        reason: "Only a recorded approver may reject or revoke an authorisation.",
      };
    }

    const nextStatus: TargetStatus =
      data.decision === "approved" ? "accepted" : data.decision === "rejected" ? "unknown" : "revoked";

    const { error } = await context.supabase
      .from("authorised_targets")
      .update({
        status: nextStatus,
        approved_by: data.decision === "approved" ? context.userId : null,
        approved_at: data.decision === "approved" ? new Date().toISOString() : null,
        revoked_at: data.decision === "revoked" ? new Date().toISOString() : null,
      })
      .eq("id", target.id);

    if (error) return { ok: false as const, code: "database_refused", reason: error.message };

    const receiptRef = `AUTH-${data.decision.toUpperCase()}-${target.id.slice(0, 8)}`;
    await context.supabase.from("authorisation_decisions").insert({
      target_id: target.id,
      decision: data.decision,
      actor_user_id: context.userId,
      evidence: bootstrapUsed ? `${data.evidence} — ${note}` : data.evidence,
      receipt_id: receiptRef,
    });
    await context.supabase.from("receipts").insert({
      receipt_kind: "containment",
      receipt_ref: receiptRef,
      subject: `${target.kind}:${target.exactIdentifier}`,
      outcome: data.decision,
      detail: { bootstrapUsed, note, claimedBy: target.claimedBy, approver: context.userId },
      issued_by: context.userId,
    });
    await context.supabase.from("audit_events").insert({
      event_kind: `authorisation.${data.decision}`,
      actor_user_id: context.userId,
      subject: `${target.kind}:${target.exactIdentifier}`,
      decision: data.decision,
      detail: { receiptRef, bootstrapUsed },
    });

    return { ok: true as const, receiptRef, standing: nextStatus, bootstrapUsed, note };
  });

export const getAuditTrail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [events, receipts, invocations, history] = await Promise.all([
      context.supabase.from("audit_events").select("*").order("occurred_at", { ascending: false }).limit(100),
      context.supabase.from("receipts").select("*").order("issued_at", { ascending: false }).limit(50),
      context.supabase.from("broker_invocations").select("*").order("invoked_at", { ascending: false }).limit(50),
      context.supabase
        .from("receipts")
        .select("receipt_ref, receipt_kind, content_hash, detail")
        .eq("receipt_kind", "import")
        .like("receipt_ref", "WAYBACK-%")
        .order("issued_at", { ascending: false })
        .limit(50),
    ]);
    return {
      events: events.data ?? [],
      receipts: receipts.data ?? [],
      invocations: invocations.data ?? [],
      historicalTimeline: await projectHistoricalTimeline(history.data ?? []),
      historicalTimelineState: history.error ? "unavailable" : "bounded",
    };
  });

/**
 * The very first steward. Two separate human acts, minutes apart.
 *
 * The first act asks for a challenge; the challenge and its expiry are written
 * into the permanent trail before anything is granted. The second act must
 * repeat the challenge exactly, inside the window, and type the acknowledgement
 * in full. Only then is the grant attempted, and it still succeeds only while
 * the register holds no owner at all.
 */

const STEWARD_WINDOW_MINUTES = 15;
const STEWARD_ACKNOWLEDGEMENT = "I accept stewardship of this register";
const CHALLENGE_KIND = "authority.owner_bootstrap_challenge";

function newChallengePhrase(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const body = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `STEWARD-${body.slice(0, 4)}-${body.slice(4)}`;
}

export const requestStewardshipChallenge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const phrase = newChallengePhrase();
    const expiresAt = new Date(Date.now() + STEWARD_WINDOW_MINUTES * 60_000).toISOString();

    const { error } = await context.supabase.from("audit_events").insert({
      event_kind: CHALLENGE_KIND,
      actor_user_id: context.userId,
      subject: "authority_register",
      decision: "challenge_issued",
      detail: { phrase, expiresAt, windowMinutes: STEWARD_WINDOW_MINUTES },
    });
    if (error) return { ok: false as const, reason: error.message };

    return {
      ok: true as const,
      phrase,
      expiresAt,
      acknowledgement: STEWARD_ACKNOWLEDGEMENT,
      windowMinutes: STEWARD_WINDOW_MINUTES,
    };
  });

const stewardConfirmSchema = z.object({
  phrase: z.string().min(1).max(64),
  acknowledgement: z.string().min(1).max(200),
});

export type ConfirmStewardshipInput = z.infer<typeof stewardConfirmSchema>;

export const confirmStewardship = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => stewardConfirmSchema.parse(data))
  .handler(async ({ data, context }) => {
    const refuse = async (code: string, reason: string) => {
      await context.supabase.from("audit_events").insert({
        event_kind: "authority.owner_bootstrap_refused",
        actor_user_id: context.userId,
        subject: "authority_register",
        decision: code,
        detail: { reason },
      });
      return { ok: false as const, code, reason };
    };

    if (data.acknowledgement.trim() !== STEWARD_ACKNOWLEDGEMENT) {
      return refuse(
        "acknowledgement_not_given",
        `The acknowledgement must be typed exactly: "${STEWARD_ACKNOWLEDGEMENT}".`,
      );
    }

    const { data: rows } = await context.supabase
      .from("audit_events")
      .select("detail, occurred_at")
      .eq("event_kind", CHALLENGE_KIND)
      .eq("actor_user_id", context.userId)
      .order("occurred_at", { ascending: false })
      .limit(1);

    const latest = rows?.[0];
    if (!latest) {
      return refuse("no_challenge_issued", "No stewardship challenge has been issued for you. Start again.");
    }

    const detail = (latest.detail ?? {}) as { phrase?: string; expiresAt?: string };
    if (!detail.phrase || !detail.expiresAt) {
      return refuse("challenge_unreadable", "The recorded challenge is incomplete. Start again.");
    }
    if (new Date(detail.expiresAt).getTime() < Date.now()) {
      return refuse(
        "challenge_expired",
        `That confirmation window has closed. A stewardship challenge lasts ${STEWARD_WINDOW_MINUTES} minutes.`,
      );
    }
    if (data.phrase.trim().toUpperCase() !== detail.phrase.toUpperCase()) {
      return refuse("challenge_mismatch", "The confirmation phrase does not match the one that was issued.");
    }

    const { data: result, error } = await context.supabase.rpc("claim_initial_owner");
    if (error) return refuse("database_refused", error.message);

    if (result === "owner_granted") {
      await context.supabase.from("receipts").insert({
        receipt_kind: "authority",
        receipt_ref: `AUTH-STEWARD-${context.userId.slice(0, 8)}`,
        subject: "authority_register",
        outcome: "owner_granted",
        detail: {
          challengeIssuedAt: latest.occurred_at,
          confirmedAt: new Date().toISOString(),
          windowMinutes: STEWARD_WINDOW_MINUTES,
          acknowledgement: STEWARD_ACKNOWLEDGEMENT,
        },
        issued_by: context.userId,
      });
      return { ok: true as const, reason: "You are recorded as owner of this register." };
    }
    if (result === "owner_already_exists") {
      return refuse(
        "owner_already_exists",
        "An owner is already recorded. Ownership is granted once, by the register, not on request.",
      );
    }
    return refuse("grant_refused", "The grant was refused.");
  });
