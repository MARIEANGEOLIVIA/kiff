import type { Person } from './person.js';

/**
 * repostOf: the original and its author (null for an original). canRepost: the original's author allows it
 * and is not the viewer. canShare: the viewer may send it to a friend in Messages (their own, or its author allows it).
 * Shared by posts, loops and stories.
 */
export function repostInfo(
  viewerId: string,
  row: { authorId: string; repostOfId: string | null },
  originals: Map<string, string>,
  people: Map<string, Person>,
  allows: Set<string>,
) {
  const originalAuthorId = row.repostOfId ? originals.get(row.repostOfId) : row.authorId;
  const originalAuthor = originalAuthorId ? people.get(originalAuthorId) : undefined;
  return {
    repostOf: row.repostOfId && originalAuthor ? { id: row.repostOfId, author: originalAuthor } : null,
    canRepost: Boolean(originalAuthorId && originalAuthorId !== viewerId && allows.has(originalAuthorId)),
    canShare: Boolean(originalAuthorId && (originalAuthorId === viewerId || allows.has(originalAuthorId))),
  };
}
