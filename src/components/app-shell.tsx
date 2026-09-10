import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

const NAV = [
  { to: "/console", label: "Authority" },
  { to: "/operations", label: "Operations" },
  { to: "/audit", label: "Audit" },
  { to: "/provenance", label: "Provenance" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <header className="border-b border-border bg-sidebar">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
          <Link to="/" className="font-mono text-sm font-semibold tracking-tight text-primary">
            DIAMOND<span className="text-muted-foreground">/security-suite</span>
          </Link>
          <nav className="flex flex-wrap gap-1">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-sm px-3 py-1.5 font-mono text-[12px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                activeProps={{ className: "bg-accent text-foreground" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => {
              void supabase.auth.signOut();
            }}
            className="ml-auto rounded-sm border border-border px-3 py-1.5 font-mono text-[12px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  );
}

export function PageHeading({
  title,
  standing,
  children,
}: {
  title: string;
  standing?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 border-b border-border pb-5">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {standing ? <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-primary">{standing}</p> : null}
      {children ? <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">{children}</p> : null}
    </div>
  );
}
