import { cn } from "@/lib/utils";

type Tone = "accepted" | "refused" | "deferred" | "absent" | "neutral";

const TONE_CLASS: Record<Tone, string> = {
  accepted: "bg-accepted/15 text-accepted border-accepted/40",
  refused: "bg-refused/15 text-refused border-refused/40",
  deferred: "bg-deferred/15 text-deferred border-deferred/40",
  absent: "bg-absent/15 text-absent border-absent/40",
  neutral: "bg-muted text-muted-foreground border-border",
};

const STANDING_TONE: Record<string, Tone> = {
  accepted: "accepted",
  established: "accepted",
  completed: "accepted",
  approved: "accepted",
  corroborated: "accepted",
  guarded: "accepted",
  evaluated: "accepted",
  claimed: "deferred",
  pending: "deferred",
  deferred: "deferred",
  declared: "deferred",
  observation: "deferred",
  proposed: "deferred",
  revoked: "refused",
  refused: "refused",
  rejected: "refused",
  expired: "refused",
  contradictory: "refused",
  quarantine: "refused",
  failed: "refused",
  unknown: "absent",
  provenance_lost: "absent",
  not_recorded: "absent",
};

export function toneFor(standing: string): Tone {
  return STANDING_TONE[standing] ?? "neutral";
}

export function Standing({ value, className }: { value: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider",
        TONE_CLASS[toneFor(value)],
        className,
      )}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
}

export function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 border-b border-border/60 py-2 text-sm last:border-b-0">
      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-foreground/90">{children}</span>
    </div>
  );
}
