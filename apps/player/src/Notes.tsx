import { useState } from "react";
import { createNote, deleteNote, type Note, noteTitle, saveNote, useNotes } from "./notes";

const formatDate = (time: number) =>
  new Date(time).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

export function Notes() {
  const notes = useNotes();
  const [selected, setSelected] = useState<string | null>(null);
  const note = notes?.find((candidate) => candidate.id === selected);

  if (selected !== null) {
    return note ? <Editor key={note.id} note={note} onClose={() => setSelected(null)} /> : null;
  }

  const open = async () => setSelected(await createNote());
  return (
    <section className="notes">
      <button type="button" onClick={open}>
        Nouvelle note
      </button>
      {notes?.length === 0 && <p>Aucune note.</p>}
      {notes?.map((note) => (
        <button
          key={note.id}
          type="button"
          className="notes__item"
          onClick={() => setSelected(note.id)}
        >
          <span className="notes__title">{noteTitle(note.body)}</span>
          <time dateTime={new Date(note.updatedAt).toISOString()}>
            {formatDate(note.updatedAt)}
          </time>
        </button>
      ))}
    </section>
  );
}

function Editor({ note, onClose }: Readonly<{ note: Note; onClose: () => void }>) {
  const [body, setBody] = useState(note.body);

  const close = () => {
    if (body.trim() === "") void deleteNote(note.id);
    onClose();
  };

  const save = async () => {
    await saveNote(note.id, body);
    close();
  };

  const remove = () => {
    if (!confirm("Supprimer cette note ?")) return;
    void deleteNote(note.id);
    onClose();
  };

  return (
    <section className="note-editor">
      <button type="button" className="note-editor__back" onClick={close}>
        ← Notes
      </button>
      <textarea
        aria-label="Note"
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
          void saveNote(note.id, event.target.value);
        }}
      />
      <div className="note-editor__actions">
        <button type="button" onClick={save}>
          Enregistrer
        </button>
        <button type="button" className="note-editor__delete" onClick={remove}>
          Supprimer
        </button>
      </div>
    </section>
  );
}
