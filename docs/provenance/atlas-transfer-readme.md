# Diamond Security Suite — Atlas source transfer

This package was read directly from the Lovable **Atlas Project** at commit:

`5a1c032e815b9a461cea79d0148fc37d863e2ad0`

It contains the bounded Diamond implementation plus the narrow set of standing,
federation, test, and reconciliation records needed to preserve identity during
transfer.

## Governing standing

- `seed.diamond-bounded-interface`: **established**
- `seed.diamond-runtime-expansion`: **deferred / no_runtime**

Importing a file does not promote its standing. The deferred successor must remain
deferred until a separately authorised promotion event passes its own evidence and
safety gates.

## Import instructions for Lovable

1. Treat this archive as source evidence from the named Atlas commit.
2. Inventory every included file before changing it.
3. Import the Diamond module, tests, routes, and UI into the new project's native
   structure without silently rewriting semantics.
4. Preserve the two Diamond identities and their present standings.
5. Use the included Atlas holonarchy and federation files as provenance/reference
   inputs. Extract only the contracts required by the standalone project; do not
   make the new project depend on Atlas internals at runtime.
6. Resolve framework imports against the new project's existing components and
   integrations. Do not invent successful integrations.
7. Do not copy or request secrets. Recreate environment configuration through
   declared variables and typed absence.
8. Run the imported Diamond tests, typecheck, and production build.
9. Record every adaptation from an Atlas-local import to a standalone equivalent.
10. Do not delete the Atlas embodiment or claim ownership cutover until comparison,
    rollback, and federation tests pass.

## Included scope

- `src/modules/diamond/**`
- Diamond routes and live-run UI component
- Diamond doctrine and tests
- Diamond identity and security seed records
- Seed standing/register and deferred-guard evidence
- Diamond federation declaration and test
- Current and historical reconciliation documents

## Expected unresolved dependencies

Some UI and server files import shared Atlas components, Supabase adapters,
constitutional modules, federation contracts, or stewardship emitters that are
not copied wholesale. Lovable should replace these with bounded standalone
interfaces or explicit adapters. This is intentional: the transfer carries
Diamond, not a disguised duplicate of Atlas.

See `SOURCE-MANIFEST.json` for the exact source identity and per-file SHA-256
hashes.
