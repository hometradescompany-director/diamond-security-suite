# Tier doctrine

## Sword and shield

Every adversarial technique the system may describe carries a **sword tier**.
Every defensive control carries a **shield tier**. The rule is one line:

> The shield must out-rank the sword, or the technique is quarantined.

A technique with no answering control is not knowledge worth publishing here; it
is a capability handed out for free. Quarantine is the default, not the exception.

## Sword tiers

| Tier | Meaning |
| --- | --- |
| `described_only` | named in prose, no procedure |
| `abstract_pattern` | shape of the technique, no operational detail |
| `simulated_technique` | reproduced against a synthetic environment only — **permanent ceiling** |

There is no tier above `simulated_technique`, and no configuration value that
introduces one. Working exploit code, live targets and authenticated intrusion
are outside this project permanently, not pending approval.

## Shield tiers

Controls rank by how much they actually demonstrate: a documented intention
ranks below a configured control, which ranks below one with recorded evidence
that it fires. Evidence is required — an unevidenced control claim does not
raise the shield tier and therefore does not unlock anything.

## Quarantine

A technique is quarantined when:

- the answering control's tier does not exceed it
- the control exists on paper but has no recorded evidence
- the pairing would raise the sword tier above the permanent ceiling

Quarantine is recorded, not silent. A reader can see that something was withheld
and why.
