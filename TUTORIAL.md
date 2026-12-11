# Build a PWA and web server, step by step

Dec 11, 2026 · @Jason

You'll build an installable notes app that still opens offline: a React + TypeScript PWA (Vite) and an Express API. In production, Express serves both from one origin, so you need no CORS setup.

You need Node 22.18 or newer (it runs TypeScript files directly), npm and Chrome.

## 1. Create the project

```bash
mkdir -p ~/Dev/Active/pwa-notes && cd ~/Dev/Active/pwa-notes
npm create vite@latest client -- --template react-ts --no-interactive
npm install --prefix client
npm install -D vite-plugin-pwa --prefix client

mkdir server && cd server
npm init -y
npm pkg set type=module scripts.dev="node --watch index.ts" scripts.start="node index.ts"
npm install express
cd ..
```

## 2. Build the web server

Create `server/index.ts`:

```typescript
import express from 'express'
import path from 'node:path'

const app = express()
const port = Number(process.env.PORT) || 3000
const dist = path.join(import.meta.dirname, '../client/dist')

app.use(express.json())

type Note = { id: string; text: string }
const notes: Note[] = [] // in memory: resets on restart

app.get('/api/notes', (_req, res) => {
  res.json(notes)
})

app.post('/api/notes', (req, res) => {
  const text = String(req.body?.text ?? '').trim()
  if (!text) {
    res.status(400).json({ error: 'text is required' })
    return
  }
  const note = { id: crypto.randomUUID(), text }
  notes.push(note)
  res.status(201).json(note)
})

// unknown API routes must 404, not fall through to the app
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'not found' })
})

app.use(express.static(dist))

// SPA fallback (Express 5 wildcard syntax)
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(dist, 'index.html'))
})

app.listen(port, () => console.log(`http://localhost:${port}`))
```

Node runs this file by stripping the types, without checking them. To type-check the server, install the types:

```bash
cd server
npm install -D typescript @types/node@22 @types/express
npm pkg set scripts.typecheck="tsc"
cd ..
```

Create `server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "esnext",
    "module": "nodenext",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true
  },
  "include": ["**/*.ts"],
  "exclude": ["node_modules"]
}
```

Run `npm run typecheck --prefix server` before you commit or in CI.

Start it with `npm run dev --prefix server`, then check it from a second terminal:

```bash
curl -X POST localhost:3000/api/notes -H 'Content-Type: application/json' -d '{"text":"hello"}'
curl localhost:3000/api/notes
```

## 3. Build the UI

Replace `client/src/App.tsx`:

```tsx
import { useEffect, useState, type SubmitEvent } from 'react'

type Note = { id: string; text: string }

export default function App() {
  const [notes, setNotes] = useState<Note[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/notes')
      .then((res) => {
        if (!res.ok) throw new Error()
        return res.json()
      })
      .then(setNotes)
      .catch(() => setError('Could not load notes'))
  }, [])

  async function addNote(e: SubmitEvent) {
    e.preventDefault()
    setError('')
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (!res.ok) throw new Error()
      const note: Note = await res.json()
      setNotes((prev) => [...prev, note])
      setText('')
    } catch {
      setError('Could not save. Are you offline?')
    }
  }

  return (
    <main>
      <h1>PWA Notes</h1>
      <form onSubmit={addNote}>
        <input value={text} onChange={(e) => setText(e.target.value)} />
        <button disabled={!text.trim()}>Add</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ul>
        {notes.map((n) => (
          <li key={n.id}>{n.text}</li>
        ))}
      </ul>
    </main>
  )
}
```

## 4. Add the icons

Save this as `client/public/logo.svg`:

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#111827"/>
  <path d="M144 168h224M144 256h224M144 344h144" stroke="#fff" stroke-width="40" stroke-linecap="round"/>
</svg>
```

Generate the PNG sizes:

```bash
cd client
npx @vite-pwa/assets-generator@2 --preset minimal-2023 public/logo.svg
cd ..
```

Then replace `client/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#111827" />
    <link rel="icon" type="image/svg+xml" href="/logo.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
    <title>PWA Notes</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

## 5. Make it a PWA

Replace `client/vite.config.ts`. This adds the manifest, the service worker and a dev proxy to the API.

```typescript
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'PWA Notes',
        short_name: 'Notes',
        theme_color: '#111827',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          {
            // GET only by default: fresh when online, cached when offline
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: { cacheName: 'api', networkTimeoutSeconds: 3 },
          },
        ],
      },
    }),
  ],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
})
```

For day-to-day work, keep the server running and start `npm run dev --prefix client` in another terminal. Open the URL Vite prints. The service worker is off in dev mode, so test PWA behaviour on the production build.

## 6. Test install and offline

Stop both dev processes, then build and run the production version:

```bash
npm run build --prefix client
npm start --prefix server
```

1. Open `http://localhost:3000` in Chrome and add a note.
2. Reload once, so the service worker caches the notes list.
3. In DevTools, open Application. Check that Manifest shows the icons and Service workers shows `sw.js` activated.
4. Install the app: click the install icon (a screen with a down arrow) at the right end of Chrome's address bar. If it isn't there, open the ⋮ menu, then Cast, save, and share, then Install page as app. It opens in its own window.
5. Stop the server and reload. The app and your notes still load.
6. Try adding a note. You get "Could not save", because writes are not queued offline.

## 7. Deploy

Deploy it as one Node web service on a host with HTTPS, such as Render or Railway. Phones need HTTPS to run the service worker; `localhost` is the only practical exception.

| Setting | Value |
| --- | --- |
| Root directory | repository root |
| Build command | `npm ci --include=dev --prefix client && npm run build --prefix client && npm ci --prefix server` |
| Start command | `npm start --prefix server` |
| Node version | 22.18 or newer |

Before pushing, add a `.gitignore` at the root containing `node_modules` and `dist`. To install on a phone, use "Add to Home Screen" in Safari on iOS, or "Install app" in Chrome on Android.

## Before using this for real

- Store notes in a database (SQLite or Postgres), since they vanish on restart.
- Add authentication and input limits. The API is open to anyone.
- If you add logins, don't cache private API responses, or clear the cache on logout.
- For offline writes, queue them in IndexedDB and replay them on reconnect.
- `npm audit` reported 4 moderate warnings on 11 December 2026, in build tooling under `vite-plugin-pwa`. Don't run `npm audit fix --force`, which downgrades the plugin.
