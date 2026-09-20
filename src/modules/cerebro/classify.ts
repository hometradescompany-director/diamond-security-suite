import type { CerebroAnomaly, MachineCaptureTelemetry } from "./types";

const clamp = (value: number) => Math.max(0, Math.min(1, value));

function anomaly(
  capture: MachineCaptureTelemetry,
  kind: CerebroAnomaly["kind"],
  confidence: number,
  summary: string,
  evidence: string[],
): CerebroAnomaly {
  return {
    id: `cerebro.anomaly.${capture.eventId}.${kind}`,
    captureEventId: capture.eventId,
    standing: "derived",
    kind,
    confidence: clamp(confidence),
    evidence,
    summary,
  };
}

/**
 * Derive anomaly candidates from machine telemetry only.
 *
 * Human annotation can enrich provenance but is never required to produce an
 * observation or anomaly. This function intentionally does not infer causality.
 */
export function classifyCapture(capture: MachineCaptureTelemetry): CerebroAnomaly[] {
  const out: CerebroAnomaly[] = [];

  if (capture.containerReadable === false || Boolean(capture.decoderError)) {
    out.push(
      anomaly(
        capture,
        "unplayable_capture",
        capture.decoderError ? 0.95 : 0.85,
        "Capture container could not be decoded.",
        [
          capture.containerReadable === false ? "containerReadable=false" : "",
          capture.decoderError ? `decoderError=${capture.decoderError}` : "",
        ].filter(Boolean),
      ),
    );
  }

  if (capture.videoTrackPresent === false && capture.mimeType?.startsWith("video/")) {
    out.push(
      anomaly(
        capture,
        "missing_video_track",
        0.95,
        "A video capture was observed without a video track.",
        ["mimeType declares video", "videoTrackPresent=false"],
      ),
    );
  }

  if (
    typeof capture.whiteFrameRatio === "number" &&
    (capture.sampledFrames ?? 0) >= 3 &&
    capture.whiteFrameRatio >= 0.98
  ) {
    out.push(
      anomaly(
        capture,
        "white_capture",
        Math.min(0.99, 0.7 + capture.whiteFrameRatio * 0.29),
        "Sampled frames are overwhelmingly near-white.",
        [
          `whiteFrameRatio=${capture.whiteFrameRatio.toFixed(4)}`,
          `sampledFrames=${capture.sampledFrames}`,
        ],
      ),
    );
  }

  const usefulMetadata = [
    capture.sizeBytes,
    capture.durationMs,
    capture.mimeType,
    capture.width,
    capture.height,
    capture.videoTrackPresent,
    capture.audioTrackPresent,
  ].filter((value) => value !== undefined);

  if (usefulMetadata.length < 2) {
    out.push(
      anomaly(
        capture,
        "metadata_incomplete",
        0.7,
        "Capture arrived without enough machine metadata for useful comparison.",
        [`metadataFields=${usefulMetadata.length}`],
      ),
    );
  }

  return out;
}
