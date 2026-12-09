import Dexie, { type Table } from 'dexie'
import type {
  AppSettings,
  Book,
  BookCollection,
  Bookmark,
  Chapter,
  CoverPresetId,
  GlobalSearchHit,
  LibraryBackupPayload,
  PersonalNote,
  ReadingTheme,
} from '../types/library'
import { countWordsAndChars, htmlToPlainText } from '../utils/pagination'

export class CodexLibraryDB extends Dexie {
  collections!: Table<BookCollection, string>
  books!: Table<Book, string>
  chapters!: Table<Chapter, string>
  bookmarks!: Table<Bookmark, string>
  notes!: Table<PersonalNote, string>
  settings!: Table<AppSettings, string>

  constructor() {
    super('CodexAntiquaLibraryDB')
    this.version(1).stores({
      collections: 'id, order, name',
      books: 'id, collectionId, title, updatedAt, lastOpenedAt, createdAt',
      chapters: 'id, bookId, order, updatedAt',
      bookmarks: 'id, bookId, chapterId, createdAt',
      notes: 'id, bookId, chapterId, updatedAt',
      settings: 'id',
    })
  }
}

export const db = new CodexLibraryDB()

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

const DEFAULT_COLLECTIONS: Array<Omit<BookCollection, 'createdAt'>> = [
  { id: 'col_programming', name: 'Programming Notes', color: '#4d88c9', isDefault: true, order: 0 },
  { id: 'col_college', name: 'College Notes', color: '#c48f3d', isDefault: true, order: 1 },
  { id: 'col_ai_ml', name: 'AI & Machine Learning', color: '#8f5ec9', isDefault: true, order: 2 },
  { id: 'col_journal', name: 'Personal Journal', color: '#b84a55', isDefault: true, order: 3 },
  { id: 'col_research', name: 'Research Papers', color: '#3b9b78', isDefault: true, order: 4 },
  { id: 'col_projects', name: 'Project Documentation', color: '#cf7438', isDefault: true, order: 5 },
  { id: 'col_important', name: 'Important Information', color: '#d4ab48', isDefault: true, order: 6 },
  { id: 'col_reading', name: 'Reading Collection', color: '#8a5d3b', isDefault: true, order: 7 },
]

let seedPromise: Promise<void> | null = null

export async function ensureInitialLibrarySeeded(): Promise<void> {
  if (seedPromise) return seedPromise
  seedPromise = (async () => {
    const existingColCount = await db.collections.count()
    const now = Date.now()

    if (existingColCount === 0) {
      await db.collections.bulkPut(
        DEFAULT_COLLECTIONS.map((col) => ({ ...col, createdAt: now }))
      )
    }

    const existingSettings = await db.settings.get('singleton')
    if (!existingSettings) {
      await db.settings.put({ id: 'singleton', readingTheme: 'parchment' })
    }

    const bookCount = await db.books.count()
    const seededMarker = localStorage.getItem('codex_antiqua_seeded_v1')
    if (bookCount === 0 && !seededMarker) {
      localStorage.setItem('codex_antiqua_seeded_v1', '1')

      const guideBookId = generateId('book')
      const mlBookId = generateId('book')
      const journalBookId = generateId('book')

      const ch1Html = `<h1>The Art of the Living Codex</h1>
<p>Welcome to your personal <strong>Digital Antique Library</strong>. Every volume resting upon this desk behaves like a tactile heirloom book while offering effortless modern writing, pasting, and formatting.</p>
<p>Click anywhere on either parchment page to write freely, or paste excerpts from articles, PDFs, and Word documents using <strong>Ctrl + V</strong>. Whenever a page fills, your text flows gracefully onto the following leaf—never overflowing outside the gilded borders.</p>
<h2>Quick Interactions</h2>
<ul>
  <li><strong>Edit Mode &amp; Reading Mode:</strong> Toggle between distraction-free reading and full rich-text composition in the top bar.</li>
  <li><strong>Turn Pages Naturally:</strong> Drag any outer page corner, click the left/right edges, use the navigation buttons, or press arrow keys in Reading Mode.</li>
  <li><strong>Chapters &amp; Bookmarks:</strong> Open the Chapters drawer to organize chapters, add chapter opening covers, bookmark leaves with the burgundy ribbon, and attach personal margin notes.</li>
</ul>
<blockquote>“A room without books is like a body without a soul.” — Marcus Tullius Cicero</blockquote>`

      const ch2Html = `<h1>Typography &amp; Craft</h1>
<p>Use the antique brass formatting ribbon above the open tome to customize font families—from <em>Times New Roman</em> and <em>Georgia</em> to <em>Garamond</em>, <em>Palatino Linotype</em>, and <em>Courier New</em>—alongside exact font sizes, ink colors, highlights, line spacing, and paragraph cadence.</p>
<p>All changes are preserved automatically inside your browser’s <strong>IndexedDB</strong> vault. Refreshing the page or returning days later restores your library, active chapter, and exact reading position.</p>`

      const mlCh1Html = `<h1>Transformers &amp; Attention</h1>
<p>Scaled dot-product attention computes relevance weights across sequence tokens in parallel, enabling long-range contextual reasoning without recurrent bottlenecks.</p>
<p><strong>Core Formulation:</strong> Each token projects into Query (Q), Key (K), and Value (V) representations. Attention scores scale by the inverse square root of key dimension <em>d<sub>k</sub></em> to stabilize gradients during training.</p>
<ul>
  <li><strong>Multi-Head Attention:</strong> Projects subspaces independently to capture syntactic, semantic, and positional relationships simultaneously.</li>
  <li><strong>Positional Encoding:</strong> Injects relative or rotary sequence order information into token embeddings.</li>
  <li><strong>Residual LayerNorm:</strong> Preserves gradient flow across deep decoder and encoder stacks.</li>
</ul>`

      const journalCh1Html = `<h1>Autumn Reflections</h1>
<p>The brass lantern casts a steady amber glow across the study table tonight. Quiet hours like these remind me why capturing ideas on warm parchment—even in digital form—makes thought feel deliberate and enduring.</p>
<p>Use this journal to collect daily observations, fleeting inspirations, sketches of projects yet to be built, and passages worth remembering.</p>`

      const ch1Counts = countWordsAndChars(ch1Html)
      const ch2Counts = countWordsAndChars(ch2Html)
      const mlCounts = countWordsAndChars(mlCh1Html)
      const jCounts = countWordsAndChars(journalCh1Html)

      await db.books.bulkPut([
        {
          id: guideBookId,
          title: 'Chronicles of the Scriptorium',
          subtitle: 'Interactive Guide & Codex Manual',
          author: 'Curator’s Edition',
          collectionId: 'col_reading',
          coverPreset: 'burgundy-gold',
          createdAt: now - 3600_000 * 48,
          updatedAt: now - 3600_000 * 2,
          lastOpenedAt: now - 60_000,
        },
        {
          id: mlBookId,
          title: 'Foundations of Machine Intelligence',
          subtitle: 'Architectures, Attention & Optimization',
          author: 'Study Compendium',
          collectionId: 'col_ai_ml',
          coverPreset: 'midnight-velvet',
          createdAt: now - 3600_000 * 72,
          updatedAt: now - 3600_000 * 6,
          lastOpenedAt: now - 3600_000 * 6,
        },
        {
          id: journalBookId,
          title: 'Folio of Quiet Hours',
          subtitle: 'Personal Journal & Marginalia',
          author: 'Private Archive',
          collectionId: 'col_journal',
          coverPreset: 'emerald-brass',
          createdAt: now - 3600_000 * 120,
          updatedAt: now - 3600_000 * 24,
          lastOpenedAt: now - 3600_000 * 24,
        },
      ])

      await db.chapters.bulkPut([
        {
          id: generateId('ch'),
          bookId: guideBookId,
          title: 'The Living Codex',
          description: 'An introduction to reading, writing, and turning leaves inside your digital library.',
          order: 0,
          hasCoverPage: false,
          contentHtml: ch1Html,
          defaultFont: "'EB Garamond', Garamond, 'Cormorant Garamond', serif",
          defaultFontSize: 16,
          lineSpacing: 1.6,
          paragraphSpacing: 'normal',
          lastPageIndex: 0,
          pageCount: 1,
          wordCount: ch1Counts.words,
          characterCount: ch1Counts.characters,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: generateId('ch'),
          bookId: guideBookId,
          title: 'Typography & Craft',
          description: 'Customizing typefaces, ink colors, chapter dividers, and permanent persistence.',
          order: 1,
          hasCoverPage: true,
          contentHtml: ch2Html,
          defaultFont: "'EB Garamond', Garamond, 'Cormorant Garamond', serif",
          defaultFontSize: 16,
          lineSpacing: 1.6,
          paragraphSpacing: 'normal',
          lastPageIndex: 0,
          pageCount: 2,
          wordCount: ch2Counts.words,
          characterCount: ch2Counts.characters,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: generateId('ch'),
          bookId: mlBookId,
          title: 'Attention Mechanisms',
          description: 'Core mathematical foundations of transformer blocks and representation scaling.',
          order: 0,
          hasCoverPage: true,
          contentHtml: mlCh1Html,
          defaultFont: "Georgia, 'Crimson Pro', serif",
          defaultFontSize: 15,
          lineSpacing: 1.6,
          paragraphSpacing: 'normal',
          lastPageIndex: 0,
          pageCount: 2,
          wordCount: mlCounts.words,
          characterCount: mlCounts.characters,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: generateId('ch'),
          bookId: journalBookId,
          title: 'Autumn Reflections',
          description: 'Notes written by lamplight.',
          order: 0,
          hasCoverPage: false,
          contentHtml: journalCh1Html,
          defaultFont: "'Palatino Linotype', 'Book Antiqua', Palatino, serif",
          defaultFontSize: 16,
          lineSpacing: 1.65,
          paragraphSpacing: 'relaxed',
          lastPageIndex: 0,
          pageCount: 1,
          wordCount: jCounts.words,
          characterCount: jCounts.characters,
          createdAt: now,
          updatedAt: now,
        },
      ])
    }
  })()
  return seedPromise
}

export async function createCollection(name: string, color = '#c48f3d'): Promise<BookCollection> {
  const count = await db.collections.count()
  const col: BookCollection = {
    id: generateId('col'),
    name: name.trim(),
    color,
    isDefault: false,
    order: count,
    createdAt: Date.now(),
  }
  await db.collections.put(col)
  return col
}

export async function renameCollection(id: string, name: string): Promise<void> {
  await db.collections.update(id, { name: name.trim() })
}

export async function deleteCollection(id: string): Promise<void> {
  const fallback = (await db.collections.orderBy('order').first())?.id ?? 'col_reading'
  if (fallback === id) return
  await db.transaction('rw', db.collections, db.books, async () => {
    await db.books.where('collectionId').equals(id).modify({ collectionId: fallback })
    await db.collections.delete(id)
  })
}

export async function createBook(params: {
  title: string
  subtitle?: string
  author?: string
  collectionId: string
  coverPreset: CoverPresetId
  coverImage?: string
  initialChapterTitle?: string
  initialContentHtml?: string
}): Promise<{ book: Book; firstChapter: Chapter }> {
  const now = Date.now()
  const bookId = generateId('book')
  const chapterId = generateId('ch')
  const initialHtml = params.initialContentHtml ?? '<p></p>'
  const counts = countWordsAndChars(initialHtml)

  const book: Book = {
    id: bookId,
    title: params.title.trim() || 'Untitled Volume',
    subtitle: params.subtitle?.trim() || '',
    author: params.author?.trim() || '',
    collectionId: params.collectionId,
    coverPreset: params.coverPreset,
    coverImage: params.coverImage || undefined,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    lastChapterId: chapterId,
    lastPageIndex: 0,
  }

  const firstChapter: Chapter = {
    id: chapterId,
    bookId,
    title: params.initialChapterTitle?.trim() || 'Chapter I',
    description: '',
    order: 0,
    hasCoverPage: false,
    contentHtml: initialHtml,
    defaultFont: "'EB Garamond', Garamond, 'Cormorant Garamond', serif",
    defaultFontSize: 16,
    lineSpacing: 1.6,
    paragraphSpacing: 'normal',
    lastPageIndex: 0,
    pageCount: 1,
    wordCount: counts.words,
    characterCount: counts.characters,
    createdAt: now,
    updatedAt: now,
  }

  await db.transaction('rw', db.books, db.chapters, async () => {
    await db.books.put(book)
    await db.chapters.put(firstChapter)
  })

  return { book, firstChapter }
}

export async function updateBook(
  bookId: string,
  changes: Partial<Omit<Book, 'id' | 'createdAt'>>
): Promise<void> {
  await db.books.update(bookId, {
    ...changes,
    updatedAt: changes.updatedAt ?? Date.now(),
  })
}

export async function duplicateBook(bookId: string): Promise<Book | null> {
  const source = await db.books.get(bookId)
  if (!source) return null
  const chapters = await db.chapters.where('bookId').equals(bookId).sortBy('order')
  const now = Date.now()
  const newBookId = generateId('book')

  const newChapters: Chapter[] = chapters.map((ch, idx) => ({
    ...ch,
    id: generateId('ch'),
    bookId: newBookId,
    order: idx,
    createdAt: now,
    updatedAt: now,
  }))

  const copyBook: Book = {
    ...source,
    id: newBookId,
    title: `${source.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    lastChapterId: newChapters[0]?.id,
    lastPageIndex: 0,
  }

  await db.transaction('rw', db.books, db.chapters, async () => {
    await db.books.put(copyBook)
    if (newChapters.length > 0) {
      await db.chapters.bulkPut(newChapters)
    }
  })

  return copyBook
}

export async function deleteBook(bookId: string): Promise<void> {
  await db.transaction('rw', db.books, db.chapters, db.bookmarks, db.notes, async () => {
    await db.chapters.where('bookId').equals(bookId).delete()
    await db.bookmarks.where('bookId').equals(bookId).delete()
    await db.notes.where('bookId').equals(bookId).delete()
    await db.books.delete(bookId)
  })
}

export async function addChapter(
  bookId: string,
  title: string,
  description = '',
  hasCoverPage = false,
  contentHtml = '<p></p>'
): Promise<Chapter> {
  const existing = await db.chapters.where('bookId').equals(bookId).sortBy('order')
  const now = Date.now()
  const counts = countWordsAndChars(contentHtml)
  const chapter: Chapter = {
    id: generateId('ch'),
    bookId,
    title: title.trim() || `Chapter ${existing.length + 1}`,
    description: description.trim(),
    order: existing.length,
    hasCoverPage,
    contentHtml,
    defaultFont: existing[existing.length - 1]?.defaultFont ?? "'EB Garamond', Garamond, 'Cormorant Garamond', serif",
    defaultFontSize: existing[existing.length - 1]?.defaultFontSize ?? 16,
    lineSpacing: existing[existing.length - 1]?.lineSpacing ?? 1.6,
    paragraphSpacing: existing[existing.length - 1]?.paragraphSpacing ?? 'normal',
    lastPageIndex: 0,
    pageCount: hasCoverPage ? 2 : 1,
    wordCount: counts.words,
    characterCount: counts.characters,
    createdAt: now,
    updatedAt: now,
  }

  await db.transaction('rw', db.chapters, db.books, async () => {
    await db.chapters.put(chapter)
    await db.books.update(bookId, { updatedAt: now })
  })

  return chapter
}

export async function updateChapter(
  chapterId: string,
  changes: Partial<Omit<Chapter, 'id' | 'bookId' | 'createdAt'>>
): Promise<void> {
  const chapter = await db.chapters.get(chapterId)
  if (!chapter) return
  const now = Date.now()
  const nextHtml = changes.contentHtml ?? chapter.contentHtml
  const counts = changes.contentHtml !== undefined ? countWordsAndChars(nextHtml) : null

  await db.transaction('rw', db.chapters, db.books, async () => {
    await db.chapters.update(chapterId, {
      ...changes,
      ...(counts ? { wordCount: counts.words, characterCount: counts.characters } : {}),
      updatedAt: now,
    })
    await db.books.update(chapter.bookId, { updatedAt: now })
  })
}

export async function deleteChapter(chapterId: string): Promise<void> {
  const ch = await db.chapters.get(chapterId)
  if (!ch) return
  const siblings = await db.chapters.where('bookId').equals(ch.bookId).sortBy('order')
  if (siblings.length <= 1) return // Never leave a book with 0 chapters

  const remaining = siblings.filter((s) => s.id !== chapterId)
  const now = Date.now()
  await db.transaction('rw', db.chapters, db.bookmarks, db.notes, db.books, async () => {
    await db.chapters.delete(chapterId)
    await db.bookmarks.where('chapterId').equals(chapterId).delete()
    await db.notes.where('chapterId').equals(chapterId).delete()
    await Promise.all(
      remaining.map((item, idx) => db.chapters.update(item.id, { order: idx }))
    )
    await db.books.update(ch.bookId, { updatedAt: now })
  })
}

export async function reorderChapters(bookId: string, orderedIds: string[]): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.chapters, db.books, async () => {
    await Promise.all(
      orderedIds.map((id, idx) => db.chapters.update(id, { order: idx }))
    )
    await db.books.update(bookId, { updatedAt: now })
  })
}

export async function moveContentBetweenChapters(
  sourceChapterId: string,
  targetChapterId: string,
  mode: 'append' | 'replace' = 'append'
): Promise<void> {
  if (sourceChapterId === targetChapterId) return
  const [src, tgt] = await Promise.all([
    db.chapters.get(sourceChapterId),
    db.chapters.get(targetChapterId),
  ])
  if (!src || !tgt) return

  const now = Date.now()
  const newTargetHtml =
    mode === 'replace'
      ? src.contentHtml
      : `${tgt.contentHtml && tgt.contentHtml !== '<p></p>' ? tgt.contentHtml : ''}${src.contentHtml}`
  const targetCounts = countWordsAndChars(newTargetHtml)

  await db.transaction('rw', db.chapters, db.books, async () => {
    await db.chapters.update(targetChapterId, {
      contentHtml: newTargetHtml || '<p></p>',
      wordCount: targetCounts.words,
      characterCount: targetCounts.characters,
      updatedAt: now,
    })
    await db.chapters.update(sourceChapterId, {
      contentHtml: '<p></p>',
      wordCount: 0,
      characterCount: 0,
      lastPageIndex: 0,
      updatedAt: now,
    })
    await db.books.update(src.bookId, { updatedAt: now })
  })
}

export async function toggleBookmark(params: {
  bookId: string
  chapterId: string
  chapterPageOffset: number
  globalPageNumber: number
  snippet: string
  label?: string
}): Promise<boolean> {
  const existing = await db.bookmarks
    .where('bookId')
    .equals(params.bookId)
    .filter(
      (b) =>
        b.chapterId === params.chapterId &&
        b.chapterPageOffset === params.chapterPageOffset
    )
    .first()

  if (existing) {
    await db.bookmarks.delete(existing.id)
    return false
  }

  await db.bookmarks.put({
    id: generateId('bm'),
    bookId: params.bookId,
    chapterId: params.chapterId,
    chapterPageOffset: params.chapterPageOffset,
    globalPageNumber: params.globalPageNumber,
    label: params.label?.trim() || `Page ${params.globalPageNumber}`,
    snippet: params.snippet.slice(0, 90),
    createdAt: Date.now(),
  })
  return true
}

export async function addPersonalNote(params: {
  bookId: string
  chapterId?: string
  pageNumber?: number
  title: string
  body: string
}): Promise<PersonalNote> {
  const now = Date.now()
  const note: PersonalNote = {
    id: generateId('note'),
    bookId: params.bookId,
    chapterId: params.chapterId,
    pageNumber: params.pageNumber,
    title: params.title.trim() || 'Margin Note',
    body: params.body.trim(),
    createdAt: now,
    updatedAt: now,
  }
  await db.notes.put(note)
  return note
}

export async function updatePersonalNote(
  noteId: string,
  changes: Partial<Pick<PersonalNote, 'title' | 'body'>>
): Promise<void> {
  await db.notes.update(noteId, { ...changes, updatedAt: Date.now() })
}

export async function deletePersonalNote(noteId: string): Promise<void> {
  await db.notes.delete(noteId)
}

export async function setReadingTheme(readingTheme: ReadingTheme): Promise<void> {
  await db.settings.put({ id: 'singleton', readingTheme })
}

export async function searchAcrossAllBooks(query: string): Promise<GlobalSearchHit[]> {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return []

  const [books, chapters] = await Promise.all([db.books.toArray(), db.chapters.toArray()])
  const bookMap = new Map(books.map((b) => [b.id, b]))
  const hits: GlobalSearchHit[] = []

  for (const ch of chapters) {
    const book = bookMap.get(ch.bookId)
    if (!book) continue
    const plain = htmlToPlainText(ch.contentHtml)
    const haystack = `${ch.title}\n${plain}`
    const lower = haystack.toLowerCase()
    const idx = lower.indexOf(trimmed)
    if (idx !== -1) {
      let matchCount = 0
      let pos = 0
      while ((pos = lower.indexOf(trimmed, pos)) !== -1) {
        matchCount++
        pos += trimmed.length
      }
      const start = Math.max(0, idx - 45)
      const end = Math.min(haystack.length, idx + trimmed.length + 85)
      const snippet =
        (start > 0 ? '…' : '') + haystack.slice(start, end).replace(/\s+/g, ' ') + (end < haystack.length ? '…' : '')
      hits.push({
        bookId: book.id,
        bookTitle: book.title,
        chapterId: ch.id,
        chapterTitle: ch.title,
        snippet,
        matchCount,
      })
    }
  }

  return hits
}

export async function exportFullLibraryBackup(): Promise<LibraryBackupPayload> {
  const [collections, books, chapters, bookmarks, notes] = await Promise.all([
    db.collections.toArray(),
    db.books.toArray(),
    db.chapters.toArray(),
    db.bookmarks.toArray(),
    db.notes.toArray(),
  ])
  return {
    version: 1,
    exportedAt: Date.now(),
    collections,
    books,
    chapters,
    bookmarks,
    notes,
  }
}

export async function importFullLibraryBackup(
  payload: LibraryBackupPayload,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ importedBooks: number; importedChapters: number }> {
  if (!payload || !Array.isArray(payload.books) || !Array.isArray(payload.chapters)) {
    throw new Error('Invalid Codex Antiqua backup file format.')
  }

  await db.transaction(
    'rw',
    [db.collections, db.books, db.chapters, db.bookmarks, db.notes],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.collections.clear(),
          db.books.clear(),
          db.chapters.clear(),
          db.bookmarks.clear(),
          db.notes.clear(),
        ])
      }
      if (Array.isArray(payload.collections) && payload.collections.length > 0) {
        await db.collections.bulkPut(payload.collections)
      }
      if (payload.books.length > 0) {
        await db.books.bulkPut(payload.books)
      }
      if (payload.chapters.length > 0) {
        await db.chapters.bulkPut(payload.chapters)
      }
      if (Array.isArray(payload.bookmarks) && payload.bookmarks.length > 0) {
        await db.bookmarks.bulkPut(payload.bookmarks)
      }
      if (Array.isArray(payload.notes) && payload.notes.length > 0) {
        await db.notes.bulkPut(payload.notes)
      }
    }
  )

  return {
    importedBooks: payload.books.length,
    importedChapters: payload.chapters.length,
  }
}

