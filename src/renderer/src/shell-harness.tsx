import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { v4 as uuid } from 'uuid'
import {
  GEMMA_MODEL,
  type AssistantChunk,
  type AssistantMessage,
  type AssistantModelCopy,
  type AssistantModelStatus,
  type AssistantUsage
} from '@shared/domain/assistant'
import { mdxPlainText } from '@shared/mdx/plain-text'
import App from './App'
import './assets/main.css'

// ---------------------------------------------------------------------------
// A dev-only page for looking at the whole shell — the sidebar, the command
// menu, the dialogs — in a plain browser, without Electron and without signing
// in: `npm run dev`, then open http://localhost:5173/shell-harness.html. The
// Electron bridge is stood in for by an in-memory one: a signed-in user, a
// dozen notes, a search that matches words anywhere in a note, and a sync that
// always says yes. Not part of the build (only index.html is), so nothing here
// ships. `harness.html` is the editor alone.
// ---------------------------------------------------------------------------

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** A note of plain paragraphs, in MDX as every note is kept. */
function paragraphs(...lines: string[]): string {
  return `${lines.join('\n\n')}\n`
}

function seed(title: string, body: string, tags: string[], age: number): Note {
  const now = Date.now()
  return {
    id: uuid(),
    title,
    body,
    // As main reads them for search.
    plainText: mdxPlainText(body),
    tags,
    createdAt: now - age - DAY,
    updatedAt: now - age,
    lastSyncedAt: now - age,
    isDeleted: false
  }
}

// A note holding more than paragraphs: a colour, a mark, a list under an item, a size.
const WRITTEN_IN_MDX = [
  'Plain words, <TextStyle color="danger">red ones</TextStyle> and <mark>marked ones</mark>.',
  '',
  '- A list',
  '',
  '  - with a list under its item',
  '',
  '<BlockStyle size="sm" color="muted">',
  '  A small, muted line.',
  '</BlockStyle>',
  ''
].join('\n')

const notes: Note[] = [
  seed('Groceries', paragraphs('Milk, eggs, bread, coffee beans.'), ['home'], 5 * 60_000),
  seed('Written in MDX', WRITTEN_IN_MDX, ['mdx'], 30 * 60_000),
  seed(
    'Reading list',
    paragraphs('Piranesi. The Overstory. A Pattern Language.'),
    ['books'],
    2 * HOUR
  ),
  seed('Sprint retro', paragraphs('What went well: the sync rewrite landed.'), ['work'], 6 * HOUR),
  seed('', paragraphs('An untitled thought about swiping rows aside.'), [], 9 * HOUR),
  seed('Trip to Kyoto', paragraphs('Fushimi Inari at dawn, then Arashiyama.'), ['travel'], DAY),
  seed(
    'Recipe: dal',
    paragraphs('Toor dal, turmeric, a tempering of cumin.'),
    ['home', 'food'],
    2 * DAY
  ),
  seed(
    'Interview notes',
    paragraphs('Strong on systems design, weaker on frontend.'),
    ['work'],
    3 * DAY
  ),
  seed('Garden plan', paragraphs('Tomatoes along the south wall.'), ['home'], 5 * DAY),
  seed('Talk outline', paragraphs('Local-first, and what it costs.'), ['work', 'writing'], 8 * DAY),
  seed('Quotes', paragraphs('Simplicity is prerequisite for reliability.'), ['writing'], 12 * DAY),
  seed('Bike maintenance', paragraphs('Chain wax every 300km.'), ['home'], 20 * DAY),
  seed('Ideas', paragraphs('A command menu. Swipe to delete.'), [], 45 * DAY)
]

// The assistant: Settings' Download, or the first message, starts a download
// that fills in a few seconds; a message then gets a canned answer, streamed
// word by word.
// `?gemma=ready` starts with the model already on disk, as if another app had
// downloaded it.
const HARNESS_MODEL = '/harness/gemma.gguf'
let modelStatus: AssistantModelStatus = new URLSearchParams(location.search).has('gemma')
  ? { state: 'ready', path: HARNESS_MODEL, source: 'lm-studio' }
  : { state: 'missing' }
const statusListeners = new Set<(status: AssistantModelStatus) => void>()
const chunkListeners = new Set<(chunk: AssistantChunk) => void>()
const turns: AssistantMessage[] = []
let downloadTimer: ReturnType<typeof setInterval> | null = null
const stopped = new Set<string>()

function setModelStatus(next: AssistantModelStatus) {
  modelStatus = next
  statusListeners.forEach((listener) => listener(next))
}

function startDownload() {
  if (downloadTimer) return
  let received = 0
  setModelStatus({ state: 'downloading', receivedBytes: 0, totalBytes: GEMMA_MODEL.size })
  downloadTimer = setInterval(() => {
    received = Math.min(GEMMA_MODEL.size, received + GEMMA_MODEL.size / 20)
    if (received < GEMMA_MODEL.size) {
      setModelStatus({
        state: 'downloading',
        receivedBytes: received,
        totalBytes: GEMMA_MODEL.size
      })
    } else {
      clearInterval(downloadTimer!)
      downloadTimer = null
      setModelStatus({ state: 'ready', path: HARNESS_MODEL, source: 'huggingface' })
    }
  }, 250)
}

function cancelDownload() {
  if (downloadTimer) clearInterval(downloadTimer)
  downloadTimer = null
  setModelStatus({ state: 'missing' })
}

/** Resolves once the model is "on disk", false if the download was stopped. */
function ensureModel(requestId: string): Promise<boolean> {
  if (modelStatus.state === 'ready') return Promise.resolve(true)
  startDownload()
  return new Promise((resolve) => {
    const poll = setInterval(() => {
      if (stopped.has(requestId)) cancelDownload()
      if (modelStatus.state === 'downloading') return
      clearInterval(poll)
      resolve(modelStatus.state === 'ready')
    }, 50)
  })
}

const tokens = (text: string) => Math.ceil(text.length / 4)

const assistant = {
  status: async () => modelStatus,
  download: async () => {
    if (modelStatus.state !== 'ready') startDownload()
  },
  cancelDownload: async () => cancelDownload(),
  messages: async (noteId: string) => turns.filter((t) => t.noteId === noteId),
  usage: async (noteId: string): Promise<AssistantUsage> => {
    const note = notes.find((n) => n.id === noteId)
    const said = turns.filter((t) => t.noteId === noteId).map((t) => t.content)
    return {
      usedTokens: 120 + tokens(note?.plainText ?? '') + said.reduce((n, t) => n + tokens(t) + 4, 0),
      contextTokens: 16_384,
      estimated: modelStatus.state !== 'ready'
    }
  },
  models: async (): Promise<AssistantModelCopy[]> =>
    modelStatus.state === 'ready'
      ? [
          {
            path: modelStatus.path,
            source: modelStatus.source,
            sizeBytes: GEMMA_MODEL.size,
            deletable: true
          }
        ]
      : [],
  deleteModel: async () => setModelStatus({ state: 'missing' }),
  send: async (noteId: string, text: string, requestId: string) => {
    if (!(await ensureModel(requestId))) return null
    turns.push({ id: uuid(), noteId, role: 'user', content: text, createdAt: Date.now() })
    const note = notes.find((n) => n.id === noteId)
    const words =
      `This note, “${note?.title || 'Untitled'}”, says: ${note?.plainText || 'nothing yet'} A **summary** in one line would be that.`.split(
        /(?<= )/
      )
    let said = ''
    for (const word of words) {
      if (stopped.has(requestId)) break
      await new Promise((resolve) => setTimeout(resolve, 60))
      said += word
      chunkListeners.forEach((listener) => listener({ requestId, text: word }))
    }
    const reply: AssistantMessage = {
      id: uuid(),
      noteId,
      role: 'assistant',
      content: said.trim(),
      createdAt: Date.now()
    }
    turns.push(reply)
    return reply
  },
  stop: async (requestId: string) => {
    stopped.add(requestId)
  },
  onStatus: (listener: (status: AssistantModelStatus) => void) => {
    statusListeners.add(listener)
    return () => statusListeners.delete(listener)
  },
  onChunk: (listener: (chunk: AssistantChunk) => void) => {
    chunkListeners.add(listener)
    return () => chunkListeners.delete(listener)
  }
}

const matches = (note: Note, term: string) =>
  [note.title, note.plainText, ...note.tags].some((field) => field.toLowerCase().includes(term))

const live = () => notes.filter((note) => !note.isDeleted)

Object.defineProperty(window, 'api', {
  value: {
    platform: 'darwin',
    frosted: true,
    notes: {
      list: async () => live().map((note) => ({ ...note })),
      search: async (query: string) => {
        const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
        return live()
          .filter((note) => terms.every((term) => matches(note, term)))
          .map((note) => ({ ...note }))
      },
      get: async (id: string) => live().find((note) => note.id === id) ?? null,
      create: async () => {
        const note = seed('', '', [], 0)
        notes.unshift(note)
        return { ...note }
      },
      update: async (id: string, fields: { title?: string; body?: string; tags?: string[] }) => {
        const note = notes.find((n) => n.id === id)
        if (!note) return null
        if (fields.title !== undefined) note.title = fields.title
        if (fields.body !== undefined) {
          note.body = fields.body
          note.plainText = mdxPlainText(note.body)
        }
        if (fields.tags !== undefined) note.tags = fields.tags
        note.updatedAt = Date.now()
        return { ...note }
      },
      delete: async (id: string) => {
        const note = notes.find((n) => n.id === id)
        if (note) note.isDeleted = true
      }
    },
    theme: {
      setSource: async () => {}
    },
    // The page's own full screen stands in for the window's.
    window: {
      isFullScreen: async () => document.fullscreenElement !== null,
      setSidebarWidth: () => {},
      setRailWidth: () => {},
      onFullScreenChange: (listener: (fullScreen: boolean) => void) => {
        const handler = () => listener(document.fullscreenElement !== null)
        document.addEventListener('fullscreenchange', handler)
        return () => document.removeEventListener('fullscreenchange', handler)
      }
    },
    sync: {
      now: async () => ({ pushed: 0, pulled: 0, ok: true }),
      pushNote: async () => true,
      status: async () => ({ pendingCount: 0, failedCount: 0, lastSyncedAt: Date.now() }),
      onChanged: () => () => {}
    },
    meta: {
      set: async () => {},
      get: async () => null
    },
    media: {
      list: async () => [],
      upload: async () => {
        throw new Error('No uploads in the harness')
      },
      updateAlt: async () => {
        throw new Error('No library in the harness')
      },
      rename: async () => {
        throw new Error('No library in the harness')
      },
      delete: async () => {},
      uploadPoster: async () => null,
      flushPending: async () => 0
    },
    assistant,
    auth: {
      googleSignIn: async () => ({ user: { id: 'harness', email: 'harness@example.com' } }),
      cancelSignIn: async () => {},
      current: async () => ({ id: 'harness', email: 'harness@example.com' }),
      signOut: async () => {}
    }
  },
  configurable: true
})

// In Electron the window itself is frosted glass and the page is clear over
// it (index.html marks `data-frosted`). A browser has no glass, so the
// harness stands a wallpaper behind the page and frosts the shell with CSS —
// a stand-in for the look, not the effect.
document.documentElement.dataset.frosted = ''
document.documentElement.dataset.frostPreview = ''
const preview = document.createElement('style')
preview.textContent = `
  html[data-frost-preview] body {
    background:
      radial-gradient(at 15% 20%, #ffab6f 0, transparent 45%),
      radial-gradient(at 85% 10%, #ff4d97 0, transparent 40%),
      radial-gradient(at 70% 80%, #4f7bff 0, transparent 50%),
      linear-gradient(160deg, #f5c7a9 0%, #c7a6ff 50%, #1f4fbf 100%);
    background-attachment: fixed;
  }
  html[data-frost-preview] #root > div {
    background: color-mix(in srgb, var(--bg-sheet) 55%, transparent);
    backdrop-filter: blur(48px) saturate(1.6);
    -webkit-backdrop-filter: blur(48px) saturate(1.6);
  }
`
document.head.append(preview)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
