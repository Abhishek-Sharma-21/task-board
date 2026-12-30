export interface MentionCandidate {
  userId: string;
  name?: string | null;
  email?: string | null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTokenMention(lowerText: string, token: string): boolean {
  if (!token) return false;
  // Require start-of-string or non-identifier char before '@', and
  // end-of-string or non-handle char after the matched token so '@al' never matches '@alice'.
  const pattern = new RegExp(
    `(?:^|[^a-z0-9._-])@${escapeRegex(token)}(?=$|[^a-z0-9._-])`,
    'i',
  );
  return pattern.test(lowerText);
}

/**
 * Extract unique user IDs mentioned via `@emailPrefix` or `@Full Name`
 * using word-boundary matching so partial handles do not false-positive.
 */
export function extractMentionedUserIds(
  text: string | null | undefined,
  candidates: MentionCandidate[],
): string[] {
  if (!text || !text.includes('@') || candidates.length === 0) {
    return [];
  }

  const lower = text.toLowerCase();
  const matched = new Set<string>();

  for (const candidate of candidates) {
    if (!candidate.userId) continue;

    const emailHandle = candidate.email?.split('@')[0]?.trim().toLowerCase();
    const fullName = candidate.name?.trim().toLowerCase();

    if (
      (emailHandle && hasTokenMention(lower, emailHandle)) ||
      (fullName && hasTokenMention(lower, fullName))
    ) {
      matched.add(candidate.userId);
    }
  }

  return Array.from(matched);
}

export function buildProjectChatActionUrl(
  organizationId: string | null | undefined,
  projectId: string,
  isPersonal: boolean,
): string {
  if (isPersonal || !organizationId) {
    return `/personal/projects/${projectId}?tab=chat`;
  }
  return `/organizations/${organizationId}/projects/${projectId}?tab=chat`;
}

export function buildTaskActionUrl(
  organizationId: string | null | undefined,
  projectId: string,
  boardId: string,
  taskId: string,
  isPersonal: boolean,
): string {
  if (isPersonal || !organizationId) {
    return `/personal/projects/${projectId}/board?boardId=${boardId}&taskId=${taskId}`;
  }
  return `/organizations/${organizationId}/projects/${projectId}/board?boardId=${boardId}&taskId=${taskId}`;
}
