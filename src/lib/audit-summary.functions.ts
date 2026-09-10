/**
 * Plain-language summaries of the audit trail.
 *
 * The summary is an explanation, never a record. It reads the append-only
 * trail, asks a language model to describe which invariant checks held and
 * which refused, and records that a summary was produced. It never writes,
 * amends or interprets a receipt into the trail itself.
 */

import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SYSTEM_PROMPT = `You explain a security system's append-only audit trail to a careful reader who is not a programmer.

The system refuses by default. Every entry is either an invariant that held or an invariant that refused an action.

Write:
1. A two-sentence overview of the period covered.
2. A section "Checks that held" — each line names the invariant in plain words and the evidence that supported it (receipt reference, subject, actor, decision).
3. A section "Checks that refused" — each line names what was attempted, which invariant refused it, and the recorded reason.
4. A short "What is not shown" note listing anything the trail does not evidence.

Rules: never claim something the entries do not show. Never say an action was safe, only that a check passed. Use no jargon, no code identifiers unless they are receipt references. Keep it under 400 words. Plain markdown, no headings above level 3.`;

export const summariseAuditTrail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) {
      return { ok: false as const, reason: "No summary service is configured for this environment." };
    }

    const [events, receipts, invocations] = await Promise.all([
      context.supabase.from("audit_events").select("*").order("occurred_at", { ascending: false }).limit(60),
      context.supabase.from("receipts").select("*").order("issued_at", { ascending: false }).limit(30),
      context.supabase.from("broker_invocations").select("*").order("invoked_at", { ascending: false }).limit(30),
    ]);

    const trail = {
      auditEvents: (events.data ?? []).map((row) => ({
        kind: row.event_kind,
        subject: row.subject,
        decision: row.decision,
        detail: row.detail,
        at: row.occurred_at,
      })),
      receipts: (receipts.data ?? []).map((row) => ({
        ref: row.receipt_ref,
        kind: row.receipt_kind,
        subject: row.subject,
        outcome: row.outcome,
        detail: row.detail,
        at: row.issued_at,
      })),
      invocations: (invocations.data ?? []).map((row) => ({
        operation: row.operation_id,
        outcome: row.outcome,
        refusal: row.refusal_reason,
        at: row.invoked_at,
      })),
    };

    if (
      trail.auditEvents.length === 0 &&
      trail.receipts.length === 0 &&
      trail.invocations.length === 0
    ) {
      return { ok: false as const, reason: "The trail holds nothing yet, so there is nothing to explain." };
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(trail) },
        ],
      }),
    });

    if (response.status === 429) {
      return { ok: false as const, reason: "The summary service is rate limited right now. Try again shortly." };
    }
    if (response.status === 402) {
      return { ok: false as const, reason: "The summary service needs credits topped up before it can run." };
    }
    if (!response.ok) {
      return { ok: false as const, reason: `The summary service refused (status ${response.status}).` };
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const summary = payload.choices?.[0]?.message?.content?.trim();
    if (!summary) {
      return { ok: false as const, reason: "The summary service returned nothing readable." };
    }

    await context.supabase.from("audit_events").insert({
      event_kind: "audit.summary_generated",
      actor_user_id: context.userId,
      subject: "audit_trail",
      decision: "explained",
      detail: {
        entriesConsidered:
          trail.auditEvents.length + trail.receipts.length + trail.invocations.length,
        note: "A summary is an explanation of the trail, never part of it.",
      },
    });

    return {
      ok: true as const,
      summary,
      entriesConsidered:
        trail.auditEvents.length + trail.receipts.length + trail.invocations.length,
      generatedAt: new Date().toISOString(),
    };
  });
