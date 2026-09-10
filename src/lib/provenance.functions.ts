/**
 * The provenance surface: where this system's material came from, what
 * standing it carried on arrival, and what is deliberately absent.
 */

import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getProvenance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [records, absences, controls, tiers, findings] = await Promise.all([
      context.supabase.from("provenance_records").select("*").order("recorded_at", { ascending: false }),
      context.supabase.from("typed_absences").select("*").order("recorded_at", { ascending: false }),
      context.supabase.from("shield_controls").select("*").order("tier_rank", { ascending: false }),
      context.supabase.from("capability_tiers").select("*").order("tier_rank", { ascending: true }),
      context.supabase
        .from("security_findings")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    return {
      records: records.data ?? [],
      absences: absences.data ?? [],
      controls: controls.data ?? [],
      tiers: tiers.data ?? [],
      findings: findings.data ?? [],
    };
  });
