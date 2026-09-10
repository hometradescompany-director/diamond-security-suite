# Contribution rules

## The three that are not negotiable

1. **Never widen reach without widening the record.** A change that lets the
   system touch more must add the authorisation path, the receipt and the test
   in the same change.
2. **Never edit an append-only record.** Not the tables, not the triggers, not a
   historical receipt. A later decision is a new receipt that references the old
   one; correction is additive.
3. **Never claim more than is demonstrated.** If the code enforces something at
   the application layer, the documentation says application layer.

## Adding an operation

An operation is added in code, never at runtime. It needs:

- an entry in the fixed catalogue with a typed parameter schema
- a declared reach and an explicit statement of whether it touches the network
- an output bound
- invariant tests covering both the accepted path and the refusals
- an entry in the README catalogue table

If the operation would execute supplied code, spawn a process, or reach a target
outside the register, it does not belong in this project.

## Tests

Invariant tests are the specification. Before opening a change:

```bash
bunx vitest run
npx tsgo --noEmit
```

A change that makes a refusal test pass by relaxing the refusal is a rejected
change.

## Standing and provenance

Imported material keeps its arrival standing. If you carry something in from
another project, record its source, its commit and its original standing, and do
not raise it in the same act.
