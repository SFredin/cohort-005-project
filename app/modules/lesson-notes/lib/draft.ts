import { MAX_NOTE_LENGTH } from "~/lib/notes";

export type NoteDraftStatus = {
  length: number;
  maxLength: number;
  tooLong: boolean;
  empty: boolean;
  /** The draft differs from the body that was last saved. */
  unsaved: boolean;
  canSave: boolean;
};

export function draftStatus(
  draft: string,
  savedBody: string | null
): NoteDraftStatus {
  // The server trims before it measures and stores, so the counter does too:
  // otherwise trailing newlines would block a note the server would accept.
  const trimmed = draft.trim();
  const length = trimmed.length;
  const tooLong = length > MAX_NOTE_LENGTH;
  const empty = length === 0;
  const unsaved = trimmed !== (savedBody ?? "").trim();

  return {
    length,
    maxLength: MAX_NOTE_LENGTH,
    tooLong,
    empty,
    unsaved,
    canSave: unsaved && !empty && !tooLong,
  };
}
