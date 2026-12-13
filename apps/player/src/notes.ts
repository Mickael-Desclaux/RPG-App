import Dexie, { type EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";

export type Note = { id: string; body: string; updatedAt: number };

const db = new Dexie("rpg-player") as Dexie & { notes: EntityTable<Note, "id"> };
db.version(1).stores({ notes: "id, updatedAt" });

// Une note vide laissée par une fermeture de l'app pendant l'édition.
void db.notes.filter((note) => note.body.trim() === "").delete();

export function listNotes(): Promise<Note[]> {
  return db.notes.orderBy("updatedAt").reverse().toArray();
}

export function useNotes(): Note[] | undefined {
  return useLiveQuery(listNotes);
}

let persistRequested = false;

export async function createNote(): Promise<string> {
  if (!persistRequested) {
    persistRequested = true;
    void navigator.storage?.persist?.();
  }
  const id = crypto.randomUUID();
  await db.notes.add({ id, body: "", updatedAt: Date.now() });
  return id;
}

export async function saveNote(id: string, body: string): Promise<void> {
  await db.notes.update(id, { body, updatedAt: Date.now() });
}

export async function deleteNote(id: string): Promise<void> {
  await db.notes.delete(id);
}

export function noteTitle(body: string): string {
  return (
    body
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line !== "") ?? "Note sans titre"
  );
}
