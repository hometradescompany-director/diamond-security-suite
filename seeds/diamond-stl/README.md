# Diamond Security Technical Level (STL) seed

Status: proposed, observation only. This standalone reference model is reviewed in Diamond Security Suite. Atlas owns identity, scope and canonical grants. Diamond retains its accepted-target register, operation catalogue, revocation and approval rules. The reference model consumes observations and returns recommendations. It has no credentials or execution adapter.

| Grade | Consequence |
| --- | --- |
| E | Read an existing result |
| D | Derive an observation from authorised inputs |
| C | Run an isolated check |
| B | Make a bounded reversible change |
| A | Promote canonical state within one domain |
| A+ | Commit an independently governed peer to a change |
| S | Change enforcement policy |
| SS | Change signing or recovery authority |
| SSS | Change who may appoint those authorities |

### Hardening brief

Keep the model small enough to audit. Evaluate the action and target together. Preserve platform holds, record missing evidence, and distinguish an action's grade from its observed outcome. Treat expired and revoked grants as unavailable. Cross-domain adoption requires evidence from each owner; merely reading a peer receipt does not commit the reader. A recommendation cannot expand Diamond's catalogue.

For the first replay, use synthetic records representing the Atlas Bun handoff: read a test receipt, run a verified isolated build, observe an outstanding GitHub approval, promote a canonical baseline, and adopt it across peers. Replay identical input deterministically. Compare recommendations with owner-labelled decisions; report avoidable prompts, missed approvals and insufficient evidence separately. Keep production enforcement and automatic approvals outside this slice.

### Local verification

Run `python3 -m unittest -v` in this directory. Dependencies: Python standard library.

### Research basis

- [Windows Common Criteria certifications](https://learn.microsoft.com/en-us/windows/security/security-foundations/certification/windows-platform-common-criteria) — scope each evidence claim to the evaluated configuration.
- [Windows Mandatory Integrity Control](https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control) — evaluate the caller and target together.
- [Diamond's authority core](https://github.com/hometradescompany-director/diamond-security-suite) — preserve bounded authorisations and attributable receipts.
