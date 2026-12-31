const SENSITIVE_KEY_RE =
  /(password|passwd|pwd|secret|token|otp|hash|cookie|authorization|bearer|signedurl|apikey|api_key|credential|cvv|cardnumber|pin|studentsopinion|parentopin|staffopin|private)/i;

/**
 * Deeply redacts confidential keys from audit metadata before persisting or logging.
 */
export function redactAuditMetadata(input: unknown, depth = 0): unknown {
  if (depth > 4) return "[TRUNCATED]";
  if (input === null || input === undefined) return input;
  if (typeof input === "string" || typeof input === "number" || typeof input === "boolean") {
    return input;
  }
  if (input instanceof Date) {
    return input.toISOString();
  }
  if (Array.isArray(input)) {
    return input.slice(0, 25).map((item) => redactAuditMetadata(item, depth + 1));
  }
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactAuditMetadata(v, depth + 1);
      }
    }
    return out;
  }
  return String(input);
}

export interface AuditEventInput {
  actorUserId?: number | null;
  actorRole?: string | null;
  collegeId?: number | null;
  orderId?: number | null;
  action: string;
  reason?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
}

/**
 * Writes a redacted audit event to SubscriptionAuditLogs.
 * Fails safely so audit hiccups never take down critical user flows.
 */
export async function logAuditEvent(event: AuditEventInput): Promise<void> {
  try {
    const [{ prisma }, { generateUniqueSID, SchemaCodes }] = await Promise.all([
      import("@/app/lib/prisma"),
      import("@/app/lib/schemaCodes"),
    ]);
    const safeMetadata = event.metadata
      ? (redactAuditMetadata(event.metadata) as Record<string, unknown>)
      : undefined;

    await prisma.subscriptionAuditLogs.create({
      data: {
        AuditSID: generateUniqueSID(SchemaCodes.SubscriptionAuditLog),
        ActorUserID: event.actorUserId ?? null,
        ActorRole: event.actorRole ?? null,
        CollegeID: event.collegeId ?? null,
        OrderID: event.orderId ?? null,
        Action: event.action.slice(0, 100),
        Reason: event.reason ? event.reason.slice(0, 500) : null,
        ...(safeMetadata ? { Metadata: safeMetadata as object } : {}),
        RequestID: event.requestId ? event.requestId.slice(0, 100) : null,
      },
    });
  } catch (err) {
    console.warn("[audit] Failed to persist audit event:", event.action, err instanceof Error ? err.message : "unknown");
  }
}
