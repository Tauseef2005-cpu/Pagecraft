import React, { useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Bookmark as BookmarkIcon,
  BookOpen,
  Check,
  Edit3,
  FileDown,
  FileUp,
  ListTree,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { toRomanNumeral } from '../../constants/typography'
import type { Bookmark, Chapter, PaginatedBookPage, PersonalNote } from '../../types/library'
import { htmlToPlainText } from '../../utils/pagination'

export type DrawerTab = 'chapters' | 'bookmarks' | 'notes' | 'search'

interface ChapterDrawerProps {
  isOpen: boolean
  activeTab: DrawerTab
  onTabChange: (tab: DrawerTab) => void
  onClose: () => void
  bookTitle: string
  chapters: Chapter[]
  activeChapterId: string
  currentGlobalPageNumber: number
  pages: PaginatedBookPage[]
  bookmarks: Bookmark[]
  notes: PersonalNote[]
  onSelectChapter: (chapter: Chapter) => void
  onAddChapter: (title: string, description: string, hasCoverPage: boolean) => void
  onRenameChapter: (chapterId: string, title: string, description: string) => void
  onToggleChapterCover: (chapterId: string, hasCoverPage: boolean) => void
  onDeleteChapter: (chapterId: string) => void
  onReorderChapter: (chapterId: string, direction: 'up' | 'down') => void
  onMoveChapterContent: (sourceId: string, targetId: string) => void
  onJumpToPage: (globalIndex: number) => void
  onToggleCurrentBookmark: () => void
  onDeleteBookmark: (id: string) => void
  onAddNote: (title: string, body: string) => void
  onDeleteNote: (id: string) => void
  onExportChapter: (chapter: Chapter, format: 'txt' | 'md' | 'pdf') => void
  onImportChapterFile: (file: File) => void
}

export const ChapterDrawer: React.FC<ChapterDrawerProps> = ({
  isOpen,
  activeTab,
  onTabChange,
  onClose,
  chapters,
  activeChapterId,
  currentGlobalPageNumber,
  pages,
  bookmarks,
  notes,
  onSelectChapter,
  onAddChapter,
  onRenameChapter,
  onToggleChapterCover,
  onDeleteChapter,
  onReorderChapter,
  onMoveChapterContent,
  onJumpToPage,
  onToggleCurrentBookmark,
  onDeleteBookmark,
  onAddNote,
  onDeleteNote,
  onExportChapter,
  onImportChapterFile,
}) => {
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newHasCover, setNewHasCover] = useState(true)
  const [showNewForm, setShowNewForm] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')

  const [movingSourceId, setMovingSourceId] = useState<string | null>(null)
  const [movingTargetId, setMovingTargetId] = useState<string>('')

  const [noteTitle, setNoteTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')

  const [searchQuery, setSearchQuery] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const activeChapter = chapters.find((c) => c.id === activeChapterId) ?? chapters[0]

  // Map chapterId -> start global page index & page count from live paginated pages
  const chapterMetaMap = useMemo(() => {
    const map = new Map<string, { startGlobalIndex: number; count: number }>()
    for (const p of pages) {
      const prev = map.get(p.chapterId)
      if (!prev) {
        map.set(p.chapterId, { startGlobalIndex: p.globalIndex, count: 1 })
      } else {
        prev.count += 1
      }
    }
    return map
  }, [pages])

  // Search across all rendered pages in the book
  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const hits: Array<{
      globalIndex: number
      pageNumber: number
      chapterTitle: string
      snippet: string
    }> = []

    for (const p of pages) {
      const text = p.isChapterCover
        ? `${p.chapterTitle} ${p.chapterDescription || ''}`
        : htmlToPlainText(p.html)
      const lower = text.toLowerCase()
      const idx = lower.indexOf(q)
      if (idx !== -1) {
        const start = Math.max(0, idx - 32)
        const end = Math.min(text.length, idx + q.length + 68)
        hits.push({
          globalIndex: p.globalIndex,
          pageNumber: p.pageNumber,
          chapterTitle: p.chapterTitle,
          snippet:
            (start > 0 ? '…' : '') +
            text.slice(start, end).replace(/\s+/g, ' ') +
            (end < text.length ? '…' : ''),
        })
      }
    }
    return hits
  }, [pages, searchQuery])

  if (!isOpen) return null

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'chapters', label: 'Chapters', icon: <ListTree className="h-3.5 w-3.5" />, badge: chapters.length },
    { id: 'bookmarks', label: 'Marks', icon: <BookmarkIcon className="h-3.5 w-3.5" />, badge: bookmarks.length },
    { id: 'notes', label: 'Notes', icon: <StickyNote className="h-3.5 w-3.5" />, badge: notes.length },
    { id: 'search', label: 'Find', icon: <Search className="h-3.5 w-3.5" /> },
  ]

  return (
    <aside className="fixed top-14 right-3 bottom-3 z-50 flex w-[345px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-[#b8862d]/45 bg-[#190e07]/96 text-[#f3e4c6] shadow-[0_20px_55px_rgba(0,0,0,0.85)] backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#b8862d]/25 px-4 py-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#dfb25b]" />
          <span
            className="text-sm font-semibold tracking-wide text-[#f7e2b5]"
            style={{ fontFamily: "'Cinzel', Georgia, serif" }}
          >
            Codex Companion
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-[#cbb07b] hover:bg-[#3a2210] hover:text-[#ffe6b0]"
          aria-label="Close companion drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-[#b8862d]/20 bg-[#130a04]">
        {tabs.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center justify-center gap-1 border-b-2 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#dfb25b] bg-[#29170b] text-[#ffe5ae]'
                  : 'border-transparent text-[#bda272] hover:bg-[#201209] hover:text-[#ebd4a4]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="rounded-full bg-[#6f151c] px-1.5 py-0.2 text-[10px] text-[#fbe3b4]">
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {activeTab === 'chapters' && (
          <div className="space-y-3">
            {/* Add & Import actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewForm((v) => !v)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#dfb25b]/45 bg-[#6f151c]/85 px-3 py-2 text-xs font-medium text-[#ffe8ba] transition-colors hover:bg-[#841b23]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Chapter
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Import TXT, Markdown, or DOCX as a new chapter"
                className="flex items-center gap-1 rounded-lg border border-[#b8862d]/35 bg-[#2a170b] px-2.5 py-2 text-xs text-[#e8cf9a] hover:border-[#dfb25b]"
              >
                <FileUp className="h-3.5 w-3.5" />
                Import
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.markdown,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) {
                    onImportChapterFile(file)
                    e.target.value = ''
                  }
                }}
              />
            </div>

            {showNewForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!newTitle.trim()) return
                  onAddChapter(newTitle, newDesc, newHasCover)
                  setNewTitle('')
                  setNewDesc('')
                  setShowNewForm(false)
                }}
                className="space-y-2 rounded-xl border border-[#b8862d]/35 bg-[#231309] p-3"
              >
                <input
                  type="text"
                  placeholder="Chapter title..."
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full rounded border border-[#b8862d]/35 bg-[#150b05] px-2.5 py-1.5 text-xs text-[#f6e5c3] focus:border-[#dfb25b] focus:outline-none"
                  autoFocus
                />
                <textarea
                  rows={2}
                  placeholder="Chapter description / epigraph (optional)..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full rounded border border-[#b8862d]/35 bg-[#150b05] px-2.5 py-1.5 text-xs text-[#f6e5c3] focus:border-[#dfb25b] focus:outline-none"
                />
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#dec593]">
                  <input
                    type="checkbox"
                    checked={newHasCover}
                    onChange={(e) => setNewHasCover(e.target.checked)}
                    className="accent-[#b8862d]"
                  />
                  Include illuminated chapter opening page
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    className="rounded px-2.5 py-1 text-xs text-[#bda272] hover:text-[#f3e4c6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-[#b8862d] px-3 py-1 text-xs font-semibold text-[#1a0e05] hover:bg-[#d6a245]"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {/* Chapter List */}
            <div className="space-y-2">
              {chapters.map((ch, idx) => {
                const isActive = ch.id === activeChapterId
                const meta = chapterMetaMap.get(ch.id)
                const isEditing = editingId === ch.id
                const isMoving = movingSourceId === ch.id
                const otherChapters = chapters.filter((o) => o.id !== ch.id)

                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-2.5 transition-all ${
                      isActive
                        ? 'border-[#dfb25b]/70 bg-[#2e1a0d] shadow-md'
                        : 'border-[#b8862d]/20 bg-[#201208] hover:border-[#b8862d]/45'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded border border-[#dfb25b]/50 bg-[#140a04] px-2 py-1 text-xs text-[#f8e7c5] focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Chapter description..."
                          className="w-full rounded border border-[#b8862d]/35 bg-[#140a04] px-2 py-1 text-xs text-[#f8e7c5] focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded px-2 py-1 text-[11px] text-[#bda272]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editTitle.trim()) {
                                onRenameChapter(ch.id, editTitle, editDesc)
                              }
                              setEditingId(null)
                            }}
                            className="flex items-center gap-1 rounded bg-[#b8862d] px-2.5 py-1 text-[11px] font-semibold text-[#1a0e05]"
                          >
                            <Check className="h-3 w-3" /> Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectChapter(ch)}
                            className="flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-semibold tracking-widest text-[#d4a348] uppercase">
                                {toRomanNumeral(idx + 1)}.
                              </span>
                              <span className="text-xs font-semibold text-[#f9e7c2]">
                                {ch.title}
                              </span>
                            </div>
                            {ch.description && (
                              <p className="mt-0.5 line-clamp-2 text-[11px] italic text-[#cbb07b]/85">
                                {ch.description}
                              </p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-[#b49663]">
                              <span>
                                {meta ? `pp. ${meta.startGlobalIndex + 1}–${meta.startGlobalIndex + meta.count}` : `${ch.pageCount} pg`}
                              </span>
                              <span>•</span>
                              <span>{ch.wordCount.toLocaleString()} words</span>
                              {ch.lastPageIndex > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="text-[#dfb25b]">Stopped on p.{ch.lastPageIndex + 1}</span>
                                </>
                              )}
                            </div>
                          </button>

                          {/* Controls */}
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => onReorderChapter(ch.id, 'up')}
                                title="Move chapter up"
                                className="rounded p-1 text-[#bfa370] hover:bg-[#3a2210] disabled:opacity-25"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === chapters.length - 1}
                                onClick={() => onReorderChapter(ch.id, 'down')}
                                title="Move chapter down"
                                className="rounded p-1 text-[#bfa370] hover:bg-[#3a2210] disabled:opacity-25"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(ch.id)
                                  setEditTitle(ch.title)
                                  setEditDesc(ch.description)
                                }}
                                title="Rename & edit description"
                                className="rounded p-1 text-[#bfa370] hover:bg-[#3a2210]"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              {chapters.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Delete chapter "${ch.title}"?`)) {
                                      onDeleteChapter(ch.id)
                                    }
                                  }}
                                  title="Delete chapter"
                                  className="rounded p-1 text-[#c97373] hover:bg-[#4f161a]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Secondary options: Opening page toggle & Move content */}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#b8862d]/15 pt-2 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => onToggleChapterCover(ch.id, !ch.hasCoverPage)}
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors ${
                              ch.hasCoverPage
                                ? 'bg-[#b8862d]/25 text-[#f4d694]'
                                : 'text-[#a38756] hover:bg-[#2c190c]'
                            }`}
                          >
                            <Sparkles className="h-3 w-3" />
                            {ch.hasCoverPage ? 'Cover Page On' : 'Add Cover Page'}
                          </button>

                          {otherChapters.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isMoving) {
                                  setMovingSourceId(null)
                                } else {
                                  setMovingSourceId(ch.id)
                                  setMovingTargetId(otherChapters[0].id)
                                }
                              }}
                              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[#cbb07b] hover:bg-[#2c190c]"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              Move Content
                            </button>
                          )}
                        </div>

                        {isMoving && otherChapters.length > 0 && (
                          <div className="mt-2 flex items-center gap-1.5 rounded border border-[#b8862d]/30 bg-[#140a04] p-2">
                            <select
                              value={movingTargetId}
                              onChange={(e) => setMovingTargetId(e.target.value)}
                              className="flex-1 rounded border border-[#b8862d]/30 bg-[#211208] px-1.5 py-1 text-[11px] text-[#f4dfb7]"
                            >
                              {otherChapters.map((target) => (
                                <option key={target.id} value={target.id}>
                                  Move to: {target.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                if (movingTargetId) {
                                  onMoveChapterContent(ch.id, movingTargetId)
                                }
                                setMovingSourceId(null)
                              }}
                              className="rounded bg-[#b8862d] px-2 py-1 text-[11px] font-semibold text-[#1a0e05]"
                            >
                              Move
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Export Active Chapter */}
            {activeChapter && (
              <div className="rounded-xl border border-[#b8862d]/25 bg-[#221309] p-3">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#dfb25b] uppercase">
                  <FileDown className="h-3.5 w-3.5" />
                  Export “{activeChapter.title}”
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onExportChapter(activeChapter, 'txt')}
                    className="rounded border border-[#b8862d]/30 bg-[#150b05] py-1.5 text-xs text-[#ecd6a8] hover:border-[#dfb25b]"
                  >
                    .TXT
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportChapter(activeChapter, 'md')}
                    className="rounded border border-[#b8862d]/30 bg-[#150b05] py-1.5 text-xs text-[#ecd6a8] hover:border-[#dfb25b]"
                  >
                    .MD
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportChapter(activeChapter, 'pdf')}
                    className="rounded border border-[#b8862d]/30 bg-[#6f151c]/80 py-1.5 text-xs font-medium text-[#ffe6b0] hover:bg-[#891b24]"
                  >
                    .PDF
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'bookmarks' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onToggleCurrentBookmark}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#dfb25b]/45 bg-[#6f151c]/85 px-3 py-2 text-xs font-medium text-[#ffe8ba] hover:bg-[#841b23]"
            >
              <BookmarkIcon className="h-3.5 w-3.5" />
              Bookmark / Unmark Current Page ({currentGlobalPageNumber})
            </button>

            {bookmarks.length === 0 ? (
              <p className="py-8 text-center text-xs italic text-[#a88d5d]">
                No bookmarks yet. Click the ribbon icon on any parchment page to mark your place.
              </p>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((bm) => {
                  const targetPage = pages.find(
                    (p) =>
                      p.chapterId === bm.chapterId &&
                      p.chapterPageOffset === bm.chapterPageOffset
                  )
                  return (
                    <div
                      key={bm.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#b8862d]/25 bg-[#221309] p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (targetPage) onJumpToPage(targetPage.globalIndex)
                        }}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f5dda8]">
                          <BookmarkIcon className="h-3 w-3 text-[#b92933]" fill="currentColor" />
                          <span>Page {targetPage ? targetPage.pageNumber : bm.globalPageNumber}</span>
                        </div>
                        {bm.snippet && (
                          <p className="mt-1 line-clamp-2 text-[11px] italic text-[#bfa370]">
                            “{bm.snippet}”
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        className="rounded p-1 text-[#c97373] hover:bg-[#4f161a]"
                        title="Remove bookmark"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!noteBody.trim()) return
                onAddNote(noteTitle || `Note on Page ${currentGlobalPageNumber}`, noteBody)
                setNoteTitle('')
                setNoteBody('')
              }}
              className="space-y-2 rounded-xl border border-[#b8862d]/30 bg-[#221309] p-3"
            >
              <input
                type="text"
                placeholder={`Note title (Page ${currentGlobalPageNumber})...`}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="w-full rounded border border-[#b8862d]/30 bg-[#150b05] px-2.5 py-1.5 text-xs text-[#f6e5c3] focus:border-[#dfb25b] focus:outline-none"
              />
              <textarea
                rows={3}
                placeholder="Write personal margin notes, references, or reminders..."
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full rounded border border-[#b8862d]/30 bg-[#150b05] px-2.5 py-1.5 text-xs text-[#f6e5c3] focus:border-[#dfb25b] focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded bg-[#b8862d] py-1.5 text-xs font-semibold text-[#1a0e05] hover:bg-[#d6a245]"
              >
                Save Margin Note
              </button>
            </form>

            {notes.length === 0 ? (
              <p className="py-6 text-center text-xs italic text-[#a88d5d]">
                No personal notes added for this book yet.
              </p>
            ) : (
              <div className="space-y-2">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#b8862d]/25 bg-[#221309] p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#f5dda8]">{n.title}</div>
                        {n.pageNumber && (
                          <div className="text-[10px] text-[#bfa370]">Page {n.pageNumber}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(n.id)}
                        className="rounded p-1 text-[#c97373] hover:bg-[#4f161a]"
                        title="Delete note"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#e2cba0]">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'search' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#bda272]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search inside this book..."
                className="w-full rounded-lg border border-[#b8862d]/35 bg-[#150b05] py-2 pr-3 pl-8 text-xs text-[#f6e5c3] focus:border-[#dfb25b] focus:outline-none"
                autoFocus
              />
            </div>

            {searchQuery.trim() === '' ? (
              <p className="py-8 text-center text-xs italic text-[#a88d5d]">
                Enter a word or phrase to search across every chapter and page of this volume.
              </p>
            ) : searchHits.length === 0 ? (
              <p className="py-8 text-center text-xs italic text-[#a88d5d]">
                No matches found for “{searchQuery}”.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] text-[#bfa370]">
                  {searchHits.length} matching page{searchHits.length === 1 ? '' : 's'}
                </div>
                {searchHits.map((hit) => (
                  <button
                    key={`${hit.globalIndex}-${hit.pageNumber}`}
                    type="button"
                    onClick={() => onJumpToPage(hit.globalIndex)}
                    className="w-full rounded-xl border border-[#b8862d]/25 bg-[#221309] p-2.5 text-left transition-colors hover:border-[#dfb25b]/60 hover:bg-[#2d1a0d]"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#f5dda8]">
                      <span>{hit.chapterTitle}</span>
                      <span className="text-[#dfb25b]">Page {hit.pageNumber}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#d8c196]">{hit.snippet}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

