import express from 'express';
import path from 'node:path';

const app = express();
const port = Number(process.env.PORT) || 3020;
const dist = path.join(import.meta.dirname, '../client/dist');

app.use(express.json());

type Note = { id: string; text: string };
const notes: Note[] = []; // in memory: resets on restart

app.get('/api/notes', (_req, res) => {
  res.json(notes);
});

app.post('/api/notes', (req, res) => {
  const text = String(req.body?.text ?? '').trim();
  if (!text) {
    res.status(400).json({ error: 'text is required' });
    return;
  }
  const note = { id: crypto.randomUUID(), text };
  notes.push(note);
  res.status(201).json(note);
});

// unknown API routes must 404, not fall through to the app
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'not found' });
});

app.use(express.static(dist));

// SPA fallback (Express 5 wildcard syntax)
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(dist, 'index.html'));
});

app.listen(port, () => console.log(`http://localhost:${port}`));
