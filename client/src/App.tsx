import { useEffect, useState, type SubmitEvent } from 'react';

type Note = { id: string; text: string };

export default function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/notes')
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setNotes)
      .catch(() => setError('Could not load notes'));
  }, []);

  async function addNote(e: SubmitEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error();
      const note: Note = await res.json();
      setNotes((prev) => [...prev, note]);
      setText('');
    } catch {
      setError('Could not save. Are you offline?');
    }
  }

  return (
    <main>
      <h1>PWA Notes</h1>
      <form onSubmit={addNote}>
        <input value={text} onChange={(e) => setText(e.target.value)} />
        <button disabled={!text.trim()}>Add</button>
      </form>
      {error && <p role='alert'>{error}</p>}
      <ul>
        {notes.map((n) => (
          <li key={n.id}>{n.text}</li>
        ))}
      </ul>
    </main>
  );
}
