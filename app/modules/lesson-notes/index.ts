import { draftStatus, type NoteDraftStatus } from "./lib/draft";

export type { NoteDraftStatus };

/**
 * What the Lesson note editor shows for the text in the box: the character
 * count against the limit, and whether Save would do anything. `savedBody` is
 * the Student's stored Note, or null when they have not written one.
 */
export function noteDraftStatus(
  draft: string,
  savedBody: string | null
): NoteDraftStatus {
  return draftStatus(draft, savedBody);
}
