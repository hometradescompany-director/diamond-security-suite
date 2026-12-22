import { describe, expect, it } from "vitest";

import {
  CEREBRO_CAPTURE_CONTRACT,
  classifyCapture,
  correlateDevelopmentContext,
  type CerebroObservation,
  type DevelopmentSnapshot,
  type MachineCaptureTelemetry,
} from "../index";

const capture = (over: Partial<MachineCaptureTelemetry> = {}): MachineCaptureTelemetry => ({
  eventId: "capture-1",
  captureId: "media-1",
  source: "android_media_store",
  observedAt: "2026-09-21T00:40:00+10:00",
  ingestedAt: "2026-09-21T00:40:01+10:00",
  artifactRef: "content://media/external/video/media/1",
  mimeType: "video/mp4",
  sizeBytes: 800_000_000,
  durationMs: 7_200_000,
  containerReadable: true,
  videoTrackPresent: true,
  audioTrackPresent: true,
  sampledFrames: 8,
  whiteFrameRatio: 0.1,
  ...over,
});

describe("Cerebro zero-entry capture", () => {
  it("classifies a white-screen capture from machine telemetry without annotation", () => {
    const anomalies = classifyCapture(capture({ whiteFrameRatio: 0.998 }));
    expect(anomalies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "white_capture",
          standing: "derived",
        }),
      ]),
    );
  });

  it("records decode failure independently of a causal theory", () => {
    const anomalies = classifyCapture(
      capture({
        containerReadable: false,
        decoderError: "moov atom not found",
      }),
    );
    expect(anomalies.some((a) => a.kind === "unplayable_capture")).toBe(true);
  });

  it("creates temporal candidates but never calls them causal", () => {
    const telemetry = capture({ whiteFrameRatio: 0.999 });
    const observation: CerebroObservation = {
      contract: CEREBRO_CAPTURE_CONTRACT,
      eventId: telemetry.eventId,
      captureId: telemetry.captureId,
      standing: "observed",
      observedAt: telemetry.observedAt,
      ingestedAt: telemetry.ingestedAt,
      artifactRef: telemetry.artifactRef,
      source: telemetry.source,
      summary: "Large screen recording observed.",
      telemetry,
    };
    const snapshots: DevelopmentSnapshot[] = [
      {
        eventId: "diamond-build-1",
        source: "repository",
        observedAt: "2026-09-21T00:39:00+10:00",
        subjectRef: "diamond-security-suite",
        revision: "abc123",
        metricName: "tracked_files",
        metricValue: 1000,
      },
    ];

    const [edge] = correlateDevelopmentContext([observation], snapshots, {
      maxDeltaMs: 120_000,
    });

    expect(edge?.kind).toBe("temporal_association");
    expect(edge?.standing).toBe("hypothesis");
    expect(edge?.causal).toBe(false);
    expect(edge?.deltaMs).toBe(60_000);
  });
});
