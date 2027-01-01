/**
 * The command broker — the only way an operation reaches anything.
 *
 * Containment claim, stated precisely: this is broker-enforced APPLICATION
 * containment. Requests are refused unless they name a catalogued operation,
 * pass its schema, and target an accepted authorisation. No untrusted
 * executable code is run in this process, and no shell, subprocess, or
 * arbitrary command path exists.
 *
 * What this is NOT: it is not demonstrated network-level egress isolation, and
 * it is not a sandbox at the operating-system or container layer. Those are
 * recorded as typed absences, not implied by this file.
 */

import { evaluateReachability, type AuthorisedTarget, type RefusalCode } from "../identity-and-authorisation/model";
import { findOperation, type OperationDefinition } from "./operations";
import { WAYBACK_IMPORT_OPERATION, waybackTargetAllowed } from "../historical-trust/wayback";

export type BrokerRefusalCode =
  | RefusalCode
  | "operation_not_catalogued"
  | "parameters_rejected"
  | "historical_scope_rejected"
  | "output_budget_exceeded"
  | "emergency_stop_engaged";

export interface BrokerRequest {
  operationId: string;
  parameters: unknown;
  target: AuthorisedTarget | null;
  invocationsInLastHour: number;
  emergencyStopEngaged: boolean;
  now: Date;
}

export type BrokerDecision =
  | {
      admitted: true;
      operation: OperationDefinition;
      target: AuthorisedTarget;
      parameters: Record<string, unknown>;
    }
  | { admitted: false; code: BrokerRefusalCode; reason: string };

export const MAX_OUTPUT_BYTES = 512_000;

export function admit(request: BrokerRequest): BrokerDecision {
  if (request.emergencyStopEngaged) {
    return {
      admitted: false,
      code: "emergency_stop_engaged",
      reason: "The emergency stop is engaged. No operation is admitted until it is explicitly cleared.",
    };
  }

  const operation = findOperation(request.operationId);
  if (!operation) {
    return {
      admitted: false,
      code: "operation_not_catalogued",
      reason: `'${request.operationId}' is not a catalogued operation. Only fixed, reviewed operations exist.`,
    };
  }

  const reachability = evaluateReachability(request.target, operation.id, request.now);
  if (!reachability.reachable) {
    return { admitted: false, code: reachability.code, reason: reachability.reason };
  }

  if (
    operation.id === WAYBACK_IMPORT_OPERATION &&
    !waybackTargetAllowed(reachability.target.kind, reachability.target.exactIdentifier)
  ) {
    return {
      admitted: false,
      code: "historical_scope_rejected",
      reason: "Wayback import requires an accepted service registered as its exact canonical public site root.",
    };
  }

  const limit = Math.min(reachability.target.rateLimitPerHour, operation.defaultRateLimitPerHour);
  if (request.invocationsInLastHour >= limit) {
    return {
      admitted: false,
      code: "rate_limit_exceeded",
      reason: `This target's hourly ceiling of ${limit} invocations has been reached. Load is a harm too.`,
    };
  }

  const parsed = operation.schema.safeParse(request.parameters);
  if (!parsed.success) {
    return {
      admitted: false,
      code: "parameters_rejected",
      reason: `Parameters do not match the '${operation.id}' schema: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"} ${issue.message}`)
        .join("; ")}`,
    };
  }

  return {
    admitted: true,
    operation,
    target: reachability.target,
    parameters: parsed.data as Record<string, unknown>,
  };
}

/** Output is truncated with an explicit marker rather than silently trimmed. */
export function boundOutput(output: string): { output: string; truncated: boolean; bytes: number } {
  const bytes = new TextEncoder().encode(output).length;
  if (bytes <= MAX_OUTPUT_BYTES) return { output, truncated: false, bytes };
  const kept = output.slice(0, MAX_OUTPUT_BYTES / 2);
  return {
    output: `${kept}\n\n[truncated: output exceeded the ${MAX_OUTPUT_BYTES}-byte broker budget]`,
    truncated: true,
    bytes,
  };
}
