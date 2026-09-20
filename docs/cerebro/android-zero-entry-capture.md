# Cerebro Android zero-entry capture

## Purpose

Cerebro must remove manual evidence transcription from routine anomaly intake.

The Android device is the sensor. The web console is a projection and review
surface, not the acquisition layer.

## Ownership boundary

- **Android companion** owns permission negotiation, local observation and local
  extraction of capture metadata.
- **Evidence/event layer** owns immutable observed facts and timestamps.
- **Cerebro** derives anomaly candidates and relationship hypotheses from those
  facts. It does not own the source media and it does not assert causality.
- **Diamond** may consume the evidence for defensive diagnosis, but Cerebro does
  not expand Diamond's offensive authority.

No duplicate storage: media remains where it already lives unless an explicit
evidence-retention policy says otherwise. Cerebro stores opaque artifact
references, hashes/metadata and derived observations.

## Zero-entry path

1. User grants the native Android companion the minimum required OS access once.
2. A media/content observer notices a new screenshot or screen recording.
3. The companion extracts metadata automatically:
   - content URI / opaque artifact reference;
   - observed and ingestion timestamps;
   - size, duration and MIME/container information;
   - width/height and audio/video track presence;
   - decoder errors;
   - a bounded sample of frames for near-white detection.
4. The companion emits a `CerebroCapture/v1` observation.
5. Cerebro derives anomalies such as `white_capture` or
   `unplayable_capture`.
6. Repository/build adapters emit development snapshots independently.
7. Cerebro may produce `temporal_association` relationships between the two.
   These remain hypotheses and explicitly carry `causal: false`.
8. A later mechanism, reproduction or independent evidence is required for any
   causal promotion.

The operator may add a note, but a note is never required for ingest.

## Privacy and authority

Default to metadata-first operation. Do not upload pixels, audio, notification
contents or unrelated device material merely because Android can expose them.

Every permission is purpose-bound and revocable. A denied permission becomes a
typed absence, not a prompt to widen scope.

Broad accessibility, notification-listener, usage-access, VPN, device-admin or
similar privileged surfaces must remain separate optional capabilities with
their own explicit purpose and evidence. They are not prerequisites for basic
screen-capture anomaly detection.

## CEREBRO-001

The initial target case is the white/unplayable screen-recording cluster.

- observation: large recordings became white or non-playing;
- context: failures were noticed in the later Diamond growth period;
- relationship standing: temporal association only;
- causal standing: unestablished;
- desired operator effort: zero routine data entry.

The first useful test is therefore not a questionnaire. It is whether the
native sensor can automatically produce enough telemetry to distinguish a
size/duration/container threshold from a development-state correlation.
