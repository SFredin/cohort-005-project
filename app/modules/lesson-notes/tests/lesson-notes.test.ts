import { describe, it, expect } from "vitest";
import { noteDraftStatus } from "../index";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

describe("noteDraftStatus", () => {
  it("cannot save an empty box when there is no note yet", () => {
    expect(noteDraftStatus("", null)).toEqual({
      length: 0,
      maxLength: MAX_NOTE_LENGTH,
      tooLong: false,
      empty: true,
      unsaved: false,
      canSave: false,
    });
  });

  it("counts whitespace-only text as empty", () => {
    const status = noteDraftStatus("  \n\t ", null);
    expect(status.empty).toBe(true);
    expect(status.length).toBe(0);
    expect(status.canSave).toBe(false);
  });

  it("can save a new note", () => {
    expect(noteDraftStatus("Generics are like functions", null)).toEqual({
      length: 27,
      maxLength: MAX_NOTE_LENGTH,
      tooLong: false,
      empty: false,
      unsaved: true,
      canSave: true,
    });
  });

  it("has nothing to save when the draft matches the saved note", () => {
    const status = noteDraftStatus("Same text", "Same text");
    expect(status.unsaved).toBe(false);
    expect(status.canSave).toBe(false);
  });

  it("ignores surrounding whitespace when comparing with the saved note", () => {
    expect(noteDraftStatus("Same text\n\n", "Same text").unsaved).toBe(false);
    expect(noteDraftStatus("Same text", "  Same text ").unsaved).toBe(false);
  });

  it("can save an edit to the saved note", () => {
    const status = noteDraftStatus("Edited text", "Same text");
    expect(status.unsaved).toBe(true);
    expect(status.canSave).toBe(true);
  });

  it("counts characters without surrounding whitespace", () => {
    expect(noteDraftStatus("  abc  ", null).length).toBe(3);
  });

  it("accepts a draft exactly at the limit", () => {
    const status = noteDraftStatus("a".repeat(MAX_NOTE_LENGTH), null);
    expect(status.tooLong).toBe(false);
    expect(status.canSave).toBe(true);
  });

  it("refuses a draft one character over the limit", () => {
    const status = noteDraftStatus("a".repeat(MAX_NOTE_LENGTH + 1), null);
    expect(status.length).toBe(MAX_NOTE_LENGTH + 1);
    expect(status.tooLong).toBe(true);
    expect(status.canSave).toBe(false);
  });

  it("marks clearing a saved note as unsaved but not savable", () => {
    const status = noteDraftStatus("", "Old note");
    expect(status.unsaved).toBe(true);
    expect(status.empty).toBe(true);
    expect(status.canSave).toBe(false);
  });
});
