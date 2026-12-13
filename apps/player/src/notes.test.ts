import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createNote, deleteNote, listNotes, noteTitle, saveNote } from "./notes";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1_000);
  for (const note of await listNotes()) await deleteNote(note.id);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("notes store", () => {
  it("lists a created note with an empty body", async () => {
    const id = await createNote();
    expect(await listNotes()).toEqual([{ id, body: "", updatedAt: 1_000 }]);
  });

  it("saves the body and bumps updatedAt", async () => {
    const id = await createNote();
    vi.setSystemTime(2_000);
    await saveNote(id, "Code du sas : 4471");
    expect(await listNotes()).toEqual([{ id, body: "Code du sas : 4471", updatedAt: 2_000 }]);
  });

  it("lists the most recently updated note first", async () => {
    const first = await createNote();
    vi.setSystemTime(2_000);
    const second = await createNote();
    vi.setSystemTime(3_000);
    await saveNote(first, "relu");
    expect((await listNotes()).map((note) => note.id)).toEqual([first, second]);
  });

  it("deletes a note", async () => {
    const kept = await createNote();
    const gone = await createNote();
    await deleteNote(gone);
    expect((await listNotes()).map((note) => note.id)).toEqual([kept]);
  });
});

describe("noteTitle", () => {
  it.each([
    ["Pont principal\nsuite", "Pont principal"],
    ["\n   \n  Soute B  \nfin", "Soute B"],
    ["", "Note sans titre"],
    ["  \n\t\n", "Note sans titre"],
  ])("%j → %j", (body, title) => {
    expect(noteTitle(body)).toBe(title);
  });
});
