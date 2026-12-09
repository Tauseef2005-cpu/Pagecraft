import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'framer-motion'
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  FileText,
  FileUp,
  FolderPlus,
  History,
  Library,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  createBook,
  createCollection,
  db,
  deleteBook,
  deleteCollection,
  duplicateBook,
  exportFullLibraryBackup,
  importFullLibraryBackup,
  renameCollection,
  searchAcrossAllBooks,
  updateBook,
} from '../../db/database'
import type {
  Book,
  GlobalSearchHit,
  LibraryBackupPayload,
  SortOption,
} from '../../types/library'
import { downloadBackupJson, parseImportedDocumentFile } from '../../utils/importExport'
import { BookCoverThumb } from './BookCoverThumb'
import { BookModal } from './BookModal'

interface LibraryHomeProps {
  onOpenBook: (bookId: string, chapterId?: string) => void
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export const LibraryHome: React.FC<LibraryHomeProps> = ({ onOpenBook }) => {
  const collections = useLiveQuery(() => db.collections.orderBy('order').toArray(), [])
  const books = useLiveQuery(() => db.books.toArray(), [])
  const chapters = useLiveQuery(() => db.chapters.toArray(), [])

  const [selectedFilter, setSelectedFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<SortOption>('recent-opened')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchScope, setSearchScope] = useState<'titles' | 'fulltext'>('titles')
  const [globalHits, setGlobalHits] = useState<GlobalSearchHit[]>([])
  const [isSearchingAll, setIsSearchingAll] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingBook, setEditingBook] = useState<Book | null>(null)
  const [renamingBookId, setRenamingBookId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const [newColOpen, setNewColOpen] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [renamingColId, setRenamingColId] = useState<string | null>(null)
  const [renameColName, setRenameColName] = useState('')

  const [statusBanner, setStatusBanner] = useState<string | null>(null)

  const importDocInputRef = useRef<HTMLInputElement | null>(null)
  const importBackupInputRef = useRef<HTMLInputElement | null>(null)

  const showToast = (msg: string) => {
    setStatusBanner(msg)
    window.setTimeout(() => setStatusBanner(null), 4000)
  }

  // Run full-text search across all books when in fulltext scope
  useEffect(() => {
    if (searchScope !== 'fulltext' || !searchQuery.trim()) {
      setGlobalHits([])
      return
    }
    let cancelled = false
    setIsSearchingAll(true)
    const timer = window.setTimeout(async () => {
      const hits = await searchAcrossAllBooks(searchQuery)
      if (!cancelled) {
        setGlobalHits(hits)
        setIsSearchingAll(false)
      }
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searchQuery, searchScope])

  const collectionMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of collections ?? []) map.set(c.id, c.name)
    return map
  }, [collections])

  const bookStatsMap = useMemo(() => {
    const map = new Map<string, { chapters: number; words: number }>()
    for (const ch of chapters ?? []) {
      const prev = map.get(ch.bookId) ?? { chapters: 0, words: 0 }
      prev.chapters += 1
      prev.words += ch.wordCount
      map.set(ch.bookId, prev)
    }
    return map
  }, [chapters])

  const recentlyEditedChapters = useMemo(() => {
    if (!chapters || !books) return []
    const bookMap = new Map(books.map((b) => [b.id, b]))
    return [...chapters]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 5)
      .map((ch) => ({ ch, book: bookMap.get(ch.bookId) }))
      .filter((item): item is { ch: NonNullable<typeof item.ch>; book: Book } => Boolean(item.book))
  }, [chapters, books])

  const filteredBooks = useMemo(() => {
    const list = [...(books ?? [])]
    const q = searchScope === 'titles' ? searchQuery.trim().toLowerCase() : ''

    const filtered = list.filter((b) => {
      if (selectedFilter !== 'all' && selectedFilter !== 'recent' && b.collectionId !== selectedFilter) {
        return false
      }
      if (q) {
        const hay = `${b.title} ${b.subtitle ?? ''} ${b.author ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    if (selectedFilter === 'recent') {
      filtered.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      return filtered
    }

    filtered.sort((a, b) => {
      if (sortBy === 'recent-opened') return b.lastOpenedAt - a.lastOpenedAt
      if (sortBy === 'recent-modified') return b.updatedAt - a.updatedAt
      if (sortBy === 'created-newest') return b.createdAt - a.createdAt
      return a.title.localeCompare(b.title)
    })

    return filtered
  }, [books, selectedFilter, sortBy, searchQuery, searchScope])

  const countPerCollection = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of books ?? []) {
      counts.set(b.collectionId, (counts.get(b.collectionId) ?? 0) + 1)
    }
    return counts
  }, [books])

  const handleImportBookDocument = async (file: File) => {
    try {
      const parsed = await parseImportedDocumentFile(file)
      const targetCol =
        selectedFilter !== 'all' && selectedFilter !== 'recent'
          ? selectedFilter
          : collections?.[0]?.id ?? 'col_reading'
      const { book } = await createBook({
        title: parsed.title,
        collectionId: targetCol,
        coverPreset: 'sepia-folio',
        initialChapterTitle: parsed.title,
        initialContentHtml: parsed.html,
      })
      showToast(`Imported "${book.title}" into your library.`)
      onOpenBook(book.id)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import document.')
    }
  }

  const handleExportJsonBackup = async () => {
    const payload = await exportFullLibraryBackup()
    downloadBackupJson(payload)
    showToast(`Exported backup with ${payload.books.length} book(s).`)
  }

  const handleRestoreJsonBackup = async (file: File) => {
    try {
      const text = await file.text()
      const payload = JSON.parse(text) as LibraryBackupPayload
      const res = await importFullLibraryBackup(payload, 'merge')
      showToast(`Restored ${res.importedBooks} book(s) and ${res.importedChapters} chapter(s).`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup JSON file.')
    }
  }

  return (
    <div className="walnut-desk-surface relative min-h-screen w-full text-[#f4e5c7]">
      {/* Warm Ambient Top Study Header */}
      <header className="sticky top-0 z-30 border-b border-[#b8862d]/25 bg-[#120a05]/88 backdrop-blur-lg">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-7">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#dfb25b]/50 bg-gradient-to-br from-[#6f151c] to-[#34090d] shadow-lg">
              <BookOpen className="h-5 w-5 text-[#f6d690]" />
            </div>
            <div>
              <h1
                className="text-lg font-bold tracking-wider text-[#f9e5ba] sm:text-xl"
                style={{ fontFamily: "'Cinzel', Georgia, serif" }}
              >
                Codex Antiqua
              </h1>
              <p className="text-[11px] tracking-wide text-[#be9f6a]">
                Personal Digital Antique Library
              </p>
            </div>
          </div>

          {/* Search Bar (Title vs Full-Text Across All Books) */}
          <div className="flex min-w-[260px] flex-1 items-center gap-1.5 sm:max-w-lg">
            <div className="relative flex-1">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-[#bfa26f]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  searchScope === 'titles'
                    ? 'Search books by title...'
                    : 'Search inside all books & chapters...'
                }
                className="w-full rounded-xl border border-[#b8862d]/35 bg-[#1d1109] py-2 pr-3 pl-9 text-xs text-[#f6e6c5] placeholder-[#9e8355] focus:border-[#dfb25b] focus:outline-none sm:text-sm"
              />
            </div>
            <div className="flex overflow-hidden rounded-xl border border-[#b8862d]/35 bg-[#1d1109] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSearchScope('titles')}
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                  searchScope === 'titles'
                    ? 'bg-[#6f151c] font-medium text-[#ffe5ae]'
                    : 'text-[#bfa26f] hover:text-[#f2ddb2]'
                }`}
              >
                Titles
              </button>
              <button
                type="button"
                onClick={() => setSearchScope('fulltext')}
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                  searchScope === 'fulltext'
                    ? 'bg-[#6f151c] font-medium text-[#ffe5ae]'
                    : 'text-[#bfa26f] hover:text-[#f2ddb2]'
                }`}
              >
                All Text
              </button>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => importDocInputRef.current?.click()}
              title="Import TXT, Markdown, or DOCX as a new book"
              className="flex items-center gap-1.5 rounded-xl border border-[#b8862d]/35 bg-[#23140b] px-3 py-2 text-xs text-[#ecd6a8] transition-colors hover:border-[#dfb25b]"
            >
              <FileUp className="h-3.5 w-3.5 text-[#dfb25b]" />
              <span className="hidden md:inline">Import File</span>
            </button>
            <input
              ref={importDocInputRef}
              type="file"
              accept=".txt,.md,.markdown,.docx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) {
                  void handleImportBookDocument(file)
                  e.target.value = ''
                }
              }}
            />

            <button
              type="button"
              onClick={() => void handleExportJsonBackup()}
              title="Export entire library backup as JSON"
              className="flex items-center gap-1.5 rounded-xl border border-[#b8862d]/35 bg-[#23140b] px-3 py-2 text-xs text-[#ecd6a8] transition-colors hover:border-[#dfb25b]"
            >
              <Download className="h-3.5 w-3.5 text-[#dfb25b]" />
              <span className="hidden lg:inline">Backup</span>
            </button>

            <button
              type="button"
              onClick={() => importBackupInputRef.current?.click()}
              title="Restore JSON library backup"
              className="flex items-center gap-1.5 rounded-xl border border-[#b8862d]/35 bg-[#23140b] px-3 py-2 text-xs text-[#ecd6a8] transition-colors hover:border-[#dfb25b]"
            >
              <Upload className="h-3.5 w-3.5 text-[#dfb25b]" />
              <span className="hidden lg:inline">Restore</span>
            </button>
            <input
              ref={importBackupInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) {
                  void handleRestoreJsonBackup(file)
                  e.target.value = ''
                }
              }}
            />

            <button
              type="button"
              onClick={() => {
                setEditingBook(null)
                setModalOpen(true)
              }}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#c89639] to-[#e0b258] px-4 py-2 text-xs font-semibold text-[#1a0d04] shadow-[0_6px_20px_rgba(200,150,57,0.35)] transition-transform hover:scale-[1.02] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Book</span>
            </button>
          </div>
        </div>
      </header>

      {/* Status Toast */}
      {statusBanner && (
        <div className="mx-auto mt-3 max-w-md rounded-xl border border-[#dfb25b]/50 bg-[#26160a] px-4 py-2 text-center text-xs text-[#ffe7b5] shadow-xl">
          {statusBanner}
        </div>
      )}

      {/* Main Content Layout: Collections Sidebar + Bookshelf */}
      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-7 lg:grid-cols-[265px_1fr]">
        {/* Collections Sidebar */}
        <aside className="h-fit rounded-2xl border border-[#b8862d]/25 bg-[#170d06]/85 p-4 shadow-xl backdrop-blur-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#dfb25b] uppercase">
              <Library className="h-3.5 w-3.5" />
              <span>Collections</span>
            </div>
            <button
              type="button"
              onClick={() => setNewColOpen((v) => !v)}
              title="Create new collection"
              className="rounded-lg p-1 text-[#d8b878] hover:bg-[#2d1a0d] hover:text-[#ffe6b0]"
            >
              <FolderPlus className="h-4 w-4" />
            </button>
          </div>

          {newColOpen && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!newColName.trim()) return
                const col = await createCollection(newColName)
                setNewColName('')
                setNewColOpen(false)
                setSelectedFilter(col.id)
              }}
              className="mb-3 space-y-2 rounded-xl border border-[#b8862d]/30 bg-[#120904] p-2.5"
            >
              <input
                type="text"
                placeholder="Collection name..."
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                className="w-full rounded border border-[#b8862d]/35 bg-[#1d1109] px-2.5 py-1.5 text-xs text-[#f6e5c3] focus:border-[#dfb25b] focus:outline-none"
                autoFocus
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewColOpen(false)}
                  className="px-2 py-1 text-[11px] text-[#b49663]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded bg-[#b8862d] px-2.5 py-1 text-[11px] font-semibold text-[#1a0e05]"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedFilter('all')}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                selectedFilter === 'all'
                  ? 'border border-[#dfb25b]/45 bg-[#6f151c]/75 text-[#ffe7b5]'
                  : 'text-[#dfca9e] hover:bg-[#24140a]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#dfb25b]" />
                All Books
              </span>
              <span className="text-[11px] opacity-75">{books?.length ?? 0}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedFilter('recent')}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                selectedFilter === 'recent'
                  ? 'border border-[#dfb25b]/45 bg-[#6f151c]/75 text-[#ffe7b5]'
                  : 'text-[#dfca9e] hover:bg-[#24140a]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-[#dfb25b]" />
                Recently Opened
              </span>
            </button>

            <div className="my-2 border-t border-[#b8862d]/15" />

            {(collections ?? []).map((col) => {
              const count = countPerCollection.get(col.id) ?? 0
              const active = selectedFilter === col.id
              const isRenaming = renamingColId === col.id

              if (isRenaming) {
                return (
                  <div
                    key={col.id}
                    className="flex items-center gap-1 rounded-xl border border-[#dfb25b]/50 bg-[#120a05] px-2 py-1.5"
                  >
                    <input
                      type="text"
                      value={renameColName}
                      onChange={(e) => setRenameColName(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-xs text-[#f6e6c5] focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (renameColName.trim()) {
                          await renameCollection(col.id, renameColName)
                        }
                        setRenamingColId(null)
                      }}
                      className="rounded bg-[#b8862d] p-1 text-[#1a0e05]"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  </div>
                )
              }

              return (
                <div key={col.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedFilter(col.id)}
                    className={`flex min-w-0 flex-1 items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                      active
                        ? 'border border-[#dfb25b]/45 bg-[#2e1a0d] font-semibold text-[#ffe7b5]'
                        : 'text-[#d9c293] hover:bg-[#24140a]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: col.color }}
                      />
                      <span className="truncate">{col.name}</span>
                    </span>
                    <span className="ml-2 text-[11px] opacity-65">{count}</span>
                  </button>

                  {!col.isDefault && (
                    <div className="hidden items-center gap-0.5 group-hover:flex">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingColId(col.id)
                          setRenameColName(col.name)
                        }}
                        className="rounded p-1 text-[#bda272] hover:bg-[#2e1a0d]"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete collection "${col.name}"? Books will remain safe.`)) {
                            void deleteCollection(col.id)
                            if (selectedFilter === col.id) setSelectedFilter('all')
                          }
                        }}
                        className="rounded p-1 text-[#c97373] hover:bg-[#4b161b]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </nav>
        </aside>

        {/* Main Library Area */}
        <section className="min-w-0 space-y-6">
          {/* Global Full-Text Search Results Panel */}
          {searchScope === 'fulltext' && searchQuery.trim() && (
            <div className="rounded-2xl border border-[#dfb25b]/35 bg-[#1b1008]/95 p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#f7e2b5]">
                  Search Results Across All Volumes ({globalHits.length})
                </h2>
                {isSearchingAll && (
                  <span className="text-xs text-[#cfa964]">Searching parchment pages...</span>
                )}
              </div>
              {globalHits.length === 0 && !isSearchingAll ? (
                <p className="text-xs italic text-[#b39765]">
                  No passages matched “{searchQuery}”.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {globalHits.map((hit) => (
                    <button
                      key={`${hit.bookId}-${hit.chapterId}`}
                      type="button"
                      onClick={() => onOpenBook(hit.bookId, hit.chapterId)}
                      className="rounded-xl border border-[#b8862d]/25 bg-[#24140a] p-3 text-left transition-colors hover:border-[#dfb25b]/60"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#f7e2b5]">
                        <span className="truncate">{hit.bookTitle}</span>
                        <span className="shrink-0 text-[10px] text-[#dfb25b]">
                          {hit.matchCount} hit{hit.matchCount > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#caa96c]">{hit.chapterTitle}</div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#dec79c]">{hit.snippet}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Recently Edited Chapters Strip */}
          {recentlyEditedChapters.length > 0 && selectedFilter === 'all' && !searchQuery.trim() && (
            <div className="rounded-2xl border border-[#b8862d]/20 bg-[#170d06]/75 p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#d4a650] uppercase">
                <History className="h-3.5 w-3.5" />
                <span>Continue Recently Edited Chapters</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
                {recentlyEditedChapters.map(({ ch, book }) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onOpenBook(book.id, ch.id)}
                    className="flex flex-col justify-between rounded-xl border border-[#b8862d]/25 bg-[#231309] p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[#dfb25b]/60"
                  >
                    <div>
                      <div className="truncate text-xs font-semibold text-[#f7e2b5]">
                        {ch.title}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#bfa16c]">{book.title}</div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-[#9f8454]">
                      <span>{ch.wordCount} words</span>
                      <span>{formatShortDate(ch.updatedAt)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* My Library Heading & Sort Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                className="text-xl font-bold text-[#fae6bb]"
                style={{ fontFamily: "'Cinzel', Georgia, serif" }}
              >
                {selectedFilter === 'all'
                  ? 'My Library'
                  : selectedFilter === 'recent'
                  ? 'Recently Opened Books'
                  : collectionMap.get(selectedFilter) ?? 'Collection'}
              </h2>
              <p className="text-xs text-[#bfa16c]">
                {filteredBooks.length} volume{filteredBooks.length === 1 ? '' : 's'} preserved on
                shelf
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#bfa16c]">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-xl border border-[#b8862d]/35 bg-[#1b1008] px-3 py-1.5 text-xs text-[#f2ddb2] focus:border-[#dfb25b] focus:outline-none"
              >
                <option value="recent-opened">Recently Opened</option>
                <option value="recent-modified">Recently Modified</option>
                <option value="alphabetical">Alphabetical (A–Z)</option>
                <option value="created-newest">Newest Created</option>
              </select>
            </div>
          </div>

          {/* Bookshelf Grid */}
          {filteredBooks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#b8862d]/30 bg-[#170d06]/65 px-6 py-16 text-center">
              <FileText className="mb-3 h-10 w-10 text-[#b8862d]/60" />
              <h3
                className="text-base font-semibold text-[#f5dfb2]"
                style={{ fontFamily: "'Cinzel', Georgia, serif" }}
              >
                No books in this view yet
              </h3>
              <p className="mt-1 max-w-md text-xs text-[#bfa16c]">
                Bind a new antique volume or import an existing TXT, Markdown, or DOCX document to
                begin writing on parchment.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingBook(null)
                  setModalOpen(true)
                }}
                className="mt-5 flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#c89639] to-[#e0b258] px-4 py-2 text-xs font-semibold text-[#1a0d04]"
              >
                <Plus className="h-4 w-4" />
                Create Your First Book
              </button>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {filteredBooks.map((book, idx) => {
                const stats = bookStatsMap.get(book.id) ?? { chapters: 1, words: 0 }
                const colName = collectionMap.get(book.collectionId) ?? 'General'
                const isRenaming = renamingBookId === book.id

                return (
                  <motion.article
                    key={book.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: Math.min(idx * 0.03, 0.25) }}
                    className="group flex flex-col rounded-2xl border border-[#b8862d]/25 bg-[#190e07]/90 p-4 shadow-[0_14px_34px_rgba(0,0,0,0.65)] transition-all hover:border-[#dfb25b]/60 hover:bg-[#211309]"
                  >
                    {/* Clickable 3D Book Cover */}
                    <button
                      type="button"
                      onClick={() => onOpenBook(book.id)}
                      className="mx-auto mb-4 w-44 cursor-pointer focus:outline-none"
                    >
                      <BookCoverThumb
                        title={book.title}
                        subtitle={book.subtitle}
                        author={book.author}
                        coverPreset={book.coverPreset}
                        coverImage={book.coverImage}
                        className="group-hover:-translate-y-1.5 group-hover:rotate-[-1deg]"
                      />
                    </button>

                    {/* Title / Inline Rename */}
                    {isRenaming ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault()
                          if (renameValue.trim()) {
                            await updateBook(book.id, { title: renameValue.trim() })
                          }
                          setRenamingBookId(null)
                        }}
                        className="mb-2 flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="min-w-0 flex-1 rounded border border-[#dfb25b] bg-[#120a05] px-2 py-1 text-xs text-[#f7e6c4] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="rounded bg-[#b8862d] p-1 text-[#1a0e05]"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <h3
                        onClick={() => onOpenBook(book.id)}
                        className="cursor-pointer truncate text-sm font-semibold text-[#fae7be] hover:text-[#ffd885]"
                        style={{ fontFamily: "'Cinzel', Georgia, serif" }}
                      >
                        {book.title}
                      </h3>
                    )}

                    {/* Collection Tag & Stats */}
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#caa86b]">
                      <span className="truncate rounded-full border border-[#b8862d]/25 bg-[#26160b] px-2 py-0.5 text-[10px]">
                        {colName}
                      </span>
                      <span className="shrink-0">
                        {stats.chapters} ch • {stats.words.toLocaleString()} w
                      </span>
                    </div>

                    {/* Created & Last Edited Dates */}
                    <div className="mt-2.5 space-y-0.5 border-t border-[#b8862d]/15 pt-2 text-[10.5px] text-[#a58a59]">
                      <div className="flex justify-between">
                        <span>Created:</span>
                        <span>{formatShortDate(book.createdAt)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Last edited:</span>
                        <span>{formatShortDate(book.updatedAt)}</span>
                      </div>
                    </div>

                    {/* Action Footer */}
                    <div className="mt-3 flex items-center justify-between gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book.id)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6f151c] py-1.5 text-xs font-medium text-[#ffe8ba] transition-colors hover:bg-[#8a1c24]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Open
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingBook(book)
                          setModalOpen(true)
                        }}
                        title="Edit book details, cover & collection"
                        className="rounded-xl border border-[#b8862d]/30 bg-[#25150a] p-1.5 text-[#d9bc84] hover:border-[#dfb25b] hover:text-[#ffe6b0]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRenamingBookId(book.id)
                          setRenameValue(book.title)
                        }}
                        title="Quick rename"
                        className="rounded-xl border border-[#b8862d]/30 bg-[#25150a] px-2 py-1.5 text-[10px] font-medium text-[#d9bc84] hover:border-[#dfb25b]"
                      >
                        Aa
                      </button>

                      <button
                        type="button"
                        onClick={() => void duplicateBook(book.id)}
                        title="Duplicate book"
                        className="rounded-xl border border-[#b8862d]/30 bg-[#25150a] p-1.5 text-[#d9bc84] hover:border-[#dfb25b] hover:text-[#ffe6b0]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete "${book.title}" and all its chapters?`)) {
                            void deleteBook(book.id)
                          }
                        }}
                        title="Delete book"
                        className="rounded-xl border border-[#8e2830]/40 bg-[#321013] p-1.5 text-[#ea9a9a] hover:bg-[#4e171c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit Book Modal */}
      <BookModal
        isOpen={modalOpen}
        editingBook={editingBook}
        collections={collections ?? []}
        defaultCollectionId={selectedFilter}
        onClose={() => {
          setModalOpen(false)
          setEditingBook(null)
        }}
        onSave={async (data) => {
          if (editingBook) {
            await updateBook(editingBook.id, {
              title: data.title,
              subtitle: data.subtitle,
              author: data.author,
              collectionId: data.collectionId,
              coverPreset: data.coverPreset,
              coverImage: data.coverImage,
            })
            setModalOpen(false)
            setEditingBook(null)
          } else {
            const { book } = await createBook({
              title: data.title,
              subtitle: data.subtitle,
              author: data.author,
              collectionId: data.collectionId,
              coverPreset: data.coverPreset,
              coverImage: data.coverImage,
            })
            setModalOpen(false)
            onOpenBook(book.id)
          }
        }}
      />
    </div>
  )
}

