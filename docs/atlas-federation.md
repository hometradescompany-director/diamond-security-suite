# Atlas federation handoff

Contract: `AtlasDiamondHandoff/v1`

Diamond Security Suite remains independently versioned and remains the final
authority over defensive execution. Atlas may provide opaque target, operation,
authority and evidence references as **review input**. A structurally valid
handoff is not an accepted Diamond target.

The local chain remains:

`Atlas handoff → Diamond local review → accepted local target → fixed operation catalogue → command broker`

Skipping any arrow fails closed.

## Explicitly not added by this wiring

- no network transport or Atlas credential;
- no automatic target registration or approval;
- no new operation or scanner;
- no shell/free-form command path;
- no promotion of `seed.diamond-runtime-expansion`;
- no shared mutable storage.

The handoff therefore connects constitutional provenance without weakening the
existing Shield > Sword boundary.
