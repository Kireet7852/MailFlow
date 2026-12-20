const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

/**
 * Splits a string of comma, semicolon, newline, or space-separated emails into
 * a deduplicated array preserving original order.
 */
export function parseEmailInput(raw: string): string[] {
  const parts = raw
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of parts) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

export function mergeEmails(existing: string[], incoming: string[]): string[] {
  const seen = new Set(existing.map((e) => e.toLowerCase()));
  const result = [...existing];
  for (const item of incoming) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export function validateRecipientGroups(
  to: string[],
  cc: string[],
  bcc: string[]
): { valid: boolean; error?: string; invalidEmails: string[] } {
  if (to.length === 0) {
    return {
      valid: false,
      error: 'Add at least one recipient email address in the To field.',
      invalidEmails: [],
    };
  }

  const invalidEmails = [...to, ...cc, ...bcc].filter((email) => !isValidEmail(email));
  if (invalidEmails.length > 0) {
    return {
      valid: false,
      error: `Invalid email address: ${invalidEmails[0]}`,
      invalidEmails,
    };
  }

  return { valid: true, invalidEmails: [] };
}

export function formatDateTime(timestampMs: number): string {
  try {
    const date = new Date(timestampMs);
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return new Date(timestampMs).toISOString();
  }
}

export function formatShortTime(timestampMs: number): string {
  const now = Date.now();
  const diffMs = now - timestampMs;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDateTime(timestampMs);
}

export function createId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
