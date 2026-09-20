// Cerebro zero-entry capture contract.
//
// Machine evidence enters here. Human annotation is optional and never required
// to create an observation. Temporal association is preserved separately from
// causal claims.

export const CEREBRO_CAPTURE_CONTRACT = "CerebroCapture/v1" as const;

export type CaptureSource =
  | "android_media_store"
  | "screen_recorder"
  | "media_probe"
  | "repository"
  | "build_system"
  | "platform_event"
  | "unknown_adapter";

export type CaptureAnomalyKind =
  | "white_capture"
  | "unplayable_capture"
  | "missing_video_track"
  | "metadata_incomplete";

export interface MachineCaptureTelemetry {
  eventId: string;
  captureId: string;
  source: CaptureSource;
  observedAt: string;
  ingestedAt: string;
  artifactRef: string;
  deviceRef?: string;
  sizeBytes?: number;
  durationMs?: number;
  mimeType?: string;
  width?: number;
  height?: number;
  containerReadable?: boolean;
  videoTrackPresent?: boolean;
  audioTrackPresent?: boolean;
  sampledFrames?: number;
  /** Fraction in [0,1] of sampled frames classified as near-white. */
  whiteFrameRatio?: number;
  decoderError?: string;
  /** Optional human note. Never required for ingest or classification. */
  operatorAnnotation?: string;
}

export interface DevelopmentSnapshot {
  eventId: string;
  source: "repository" | "build_system" | "platform_event";
  observedAt: string;
  subjectRef: string;
  revision?: string;
  metricName?: string;
  metricValue?: number;
}

export interface CerebroObservation {
  contract: typeof CEREBRO_CAPTURE_CONTRACT;
  eventId: string;
  captureId: string;
  standing: "observed";
  observedAt: string;
  ingestedAt: string;
  artifactRef: string;
  source: CaptureSource;
  summary: string;
  telemetry: MachineCaptureTelemetry;
}

export interface CerebroAnomaly {
  id: string;
  captureEventId: string;
  standing: "derived";
  kind: CaptureAnomalyKind;
  confidence: number;
  evidence: string[];
  summary: string;
}

export interface CerebroRelationshipCandidate {
  id: string;
  leftEventId: string;
  rightEventId: string;
  kind: "temporal_association";
  standing: "hypothesis";
  deltaMs: number;
  summary: string;
  /** Always false until an independent mechanism/reproduction promotes it. */
  causal: false;
}
