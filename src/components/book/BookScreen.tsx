import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Editor } from '@tiptap/react'
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ListTree,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Search,
  StickyNote,
  Sun,
} from 'lucide-react'
import { toRomanNumeral } from '../../constants/typography'
import {
  addChapter,
  addPersonalNote,
  db,
  deleteChapter,
  deletePersonalNote,
  moveContentBetweenChapters,
  reorderChapters,
  setReadingTheme,
  toggleBookmark,
  updateBook,
  updateChapter,
} from '../../db/database'
import type {
  Chapter,
  PaginatedBookPage,
  ParagraphSpacingPreset,
  ReadingTheme,
} from '../../types/library'
import {
  exportChapterAsMarkdown,
  exportChapterAsPdf,
  exportChapterAsTxt,
  parseImportedDocumentFile,
} from '../../utils/importExport'
import {
  countWordsAndChars,
  htmlToPlainText,
  insertHtmlAtTextOffset,
  mergePaginatedPagesToHtml,
  paginateHtmlToPages,
} from '../../utils/pagination'
import { plainTextToHtmlParagraphs, sanitizePastedHtml } from '../../extensions/TipTapExtensions'
import { BookEditorToolbar } from './BookEditorToolbar'
import { ChapterDrawer, type DrawerTab } from './ChapterDrawer'
import { FlipBookStage, type FlipBookHandle } from './FlipBookStage'
import { computeContentDimensions } from './pageLayout'

interface BookScreenProps {
  bookId: string
  initialChapterId?: string
  onBackToLibrary: () => void
}

function stripInlineFontStyle(html: string, stripFamily: boolean, stripSize: boolean): string {
  if (!html) return '<p></p>'
  const parser = new DOMParser()
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html')
  doc.body.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
    if (stripFamily) el.style.fontFamily = ''
    if (stripSize) el.style.fontSize = ''
    if (!el.getAttribute('style')?.trim()) {
      el.removeAttribute('style')
    }
  })
  return doc.body.firstElementChild?.innerHTML || '<p></p>'
}

export const BookScreen: React.FC<BookScreenProps> = ({
  bookId,
  initialChapterId,
  onBackToLibrary,
}) => {
  const book = useLiveQuery(() => db.books.get(bookId), [bookId])
  const chapters = useLiveQuery(
    () => db.chapters.where('bookId').equals(bookId).sortBy('order'),
    [bookId]
  )
  const bookmarks = useLiveQuery(
    () => db.bookmarks.where('bookId').equals(bookId).sortBy('createdAt'),
    [bookId]
  )
  const notes = useLiveQuery(
    () => db.notes.where('bookId').equals(bookId).reverse().sortBy('updatedAt'),
    [bookId]
  )
  const appSettings = useLiveQuery(() => db.settings.get('singleton'), [])

  const readingTheme: ReadingTheme = appSettings?.readingTheme ?? 'parchment'

  const [isReadingMode, setIsReadingMode] = useState(false)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('chapters')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')

  const [activeEditor, setActiveEditor] = useState<Editor | null>(null)
  const [focusedPage, setFocusedPage] = useState<PaginatedBookPage | null>(null)
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0)
  const [hasRestoredInitialPage, setHasRestoredInitialPage] = useState<boolean>(false)
  const [jumpInput, setJumpInput] = useState<string>('')
  const [pendingJumpChapterId, setPendingJumpChapterId] = useState<string | null>(null)
  const [pendingCaretTarget, setPendingCaretTarget] = useState<{
    globalIndex: number
    charOffset: number
  } | null>(null)
  const [optimisticHtmlMap, setOptimisticHtmlMap] = useState<Record<string, string>>({})
  const [liveCountTick, setLiveCountTick] = useState(0)

  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1366,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  })

  const flipHandleRef = useRef<FlipBookHandle | null>(null)
  const hasInitializedPageRef = useRef<boolean>(false)
  // Holds live page slices while typing before debounce saves merged HTML
  const liveSlicesRef = useRef<Map<string, string[]>>(new Map())
  const sliceEpochRef = useRef<number>(0)
  const lockedEpochRef = useRef<number | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  const pendingSavePayloadRef = useRef<{ chapterId: string; html: string; pageCount: number } | null>(
    null
  )

  // Track viewport size cleanly for responsive antique cradle sizing
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Track browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const isPortrait = viewport.w < 860

  // Compute responsive stage + page dimensions keeping the open book as the central hero
  const { stageW, stageH, pageWidth, pageHeight } = useMemo(() => {
    const chromeH = isReadingMode ? 104 : 158
    const availW = Math.max(320, viewport.w - 20)
    const availH = Math.max(360, viewport.h - chromeH)

    if (isPortrait) {
      const pw = Math.min(availW - 24, 460)
      const ph = Math.max(380, Math.min(availH - 28, Math.round(pw * 1.28)))
      return { stageW: pw + 24, stageH: ph + 28, pageWidth: pw, pageHeight: ph }
    }

    const sW = Math.min(availW, Math.round(availH * (16 / 9)), 1560)
    const sH = Math.round(sW * (9 / 16))
    const pw = Math.round((sW * 0.713) / 2)
    const ph = Math.round(sH * 0.793)
    return { stageW: sW, stageH: sH, pageWidth: pw, pageHeight: ph }
  }, [viewport, isReadingMode, isPortrait])

  const { contentWidth, contentHeight } = useMemo(
    () => computeContentDimensions(pageWidth, pageHeight),
    [pageWidth, pageHeight]
  )

  // Paginate all chapters deterministically into global physical book pages
  const pages: PaginatedBookPage[] = useMemo(() => {
    if (!chapters || chapters.length === 0) return []
    const result: PaginatedBookPage[] = []
    const nextSlicesMap = new Map<string, string[]>()

    chapters.forEach((ch, chIdx) => {
      const roman = toRomanNumeral(chIdx + 1)
      let chOffset = 0

      if (ch.hasCoverPage) {
        result.push({
          globalIndex: result.length,
          pageNumber: result.length + 1,
          chapterId: ch.id,
          chapterTitle: ch.title,
          chapterOrder: chIdx,
          chapterPageOffset: chOffset,
          isChapterCover: true,
          chapterDescription: ch.description,
          chapterRomanNumeral: roman,
          html: '',
          defaultFont: ch.defaultFont,
          defaultFontSize: ch.defaultFontSize,
          lineSpacing: ch.lineSpacing,
          paragraphSpacing: ch.paragraphSpacing,
          side: result.length % 2 === 0 ? 'left' : 'right',
        })
        chOffset++
      }

      const effectiveHtml = optimisticHtmlMap[ch.id] ?? ch.contentHtml
      const contentPages = paginateHtmlToPages(effectiveHtml, {
        contentWidth,
        contentHeight,
        defaultFont: ch.defaultFont,
        defaultFontSize: ch.defaultFontSize,
        lineSpacing: ch.lineSpacing,
        paragraphSpacing: ch.paragraphSpacing,
      })

      nextSlicesMap.set(ch.id, contentPages)

      contentPages.forEach((pageHtml) => {
        result.push({
          globalIndex: result.length,
          pageNumber: result.length + 1,
          chapterId: ch.id,
          chapterTitle: ch.title,
          chapterOrder: chIdx,
          chapterPageOffset: chOffset,
          isChapterCover: false,
          html: pageHtml,
          defaultFont: ch.defaultFont,
          defaultFontSize: ch.defaultFontSize,
          lineSpacing: ch.lineSpacing,
          paragraphSpacing: ch.paragraphSpacing,
          side: result.length % 2 === 0 ? 'left' : 'right',
        })
        chOffset++
      })
    })

    liveSlicesRef.current = nextSlicesMap
    sliceEpochRef.current += 1
    lockedEpochRef.current = null
    return result
  }, [chapters, contentWidth, contentHeight, optimisticHtmlMap])

  // Keep optimisticHtmlMap in sync with Dexie's live chapters
  // Only remove an optimistic entry once useLiveQuery has actually updated to match
  useEffect(() => {
    if (!chapters || Object.keys(optimisticHtmlMap).length === 0) return
    setOptimisticHtmlMap((prev) => {
      let changed = false
      const next = { ...prev }
      for (const chId of Object.keys(prev)) {
        const liveCh = chapters.find((c) => c.id === chId)
        if (liveCh && liveCh.contentHtml === prev[chId]) {
          delete next[chId]
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [chapters, optimisticHtmlMap])

  // Restore last opened page (or requested chapter) on initial load BEFORE FlipBook mounts
  useEffect(() => {
    if (hasInitializedPageRef.current || !book || !chapters || pages.length === 0) return
    hasInitializedPageRef.current = true

    if (initialChapterId) {
      const targetCh = chapters.find((c) => c.id === initialChapterId)
      const chPages = pages.filter((p) => p.chapterId === initialChapterId)
      if (targetCh && chPages.length > 0) {
        const clampedOffset = Math.min(targetCh.lastPageIndex || 0, chPages.length - 1)
        const target = chPages[clampedOffset] ?? chPages[0]
        setCurrentPageIndex(target.globalIndex)
        setHasRestoredInitialPage(true)
        return
      }
    }

    const savedGlobal = book.lastPageIndex ?? 0
    setCurrentPageIndex(Math.max(0, Math.min(savedGlobal, pages.length - 1)))
    setHasRestoredInitialPage(true)
  }, [book, chapters, pages, initialChapterId])

  // Flush any pending unsaved edits cleanly before leaving or unloading
  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    const pending = pendingSavePayloadRef.current
    if (pending) {
      pendingSavePayloadRef.current = null
      await updateChapter(pending.chapterId, {
        contentHtml: pending.html,
        pageCount: pending.pageCount,
      })
      setSaveState('saved')
    }
  }, [])

  useEffect(() => {
    const handleBeforeUnload = () => {
      void flushPendingSave()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      void flushPendingSave()
    }
  }, [flushPendingSave])

  // Keyboard navigation in Reading Mode
  useEffect(() => {
    if (!isReadingMode) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        flipHandleRef.current?.flipNext()
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        flipHandleRef.current?.flipPrev()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isReadingMode])

  const currentPage = pages[currentPageIndex] ?? pages[0] ?? null
  const activeChapter = useMemo(() => {
    if (!chapters || chapters.length === 0) return null
    const targetId = focusedPage?.chapterId ?? currentPage?.chapterId ?? chapters[0].id
    return chapters.find((c) => c.id === targetId) ?? chapters[0]
  }, [chapters, focusedPage, currentPage])

  const activeChapterLiveCounts = useMemo(() => {
    void liveCountTick
    if (!activeChapter) return { words: 0, characters: 0 }
    const slices = liveSlicesRef.current.get(activeChapter.id)
    if (slices) {
      return countWordsAndChars(mergePaginatedPagesToHtml(slices))
    }
    return { words: activeChapter.wordCount, characters: activeChapter.characterCount }
  }, [activeChapter, pages, liveCountTick])

  // Deterministic jump when a new chapter is created and paginated into `pages`
  useEffect(() => {
    if (!pendingJumpChapterId || pages.length === 0 || !book) return
    const firstPage = pages.find((p) => p.chapterId === pendingJumpChapterId)
    if (firstPage) {
      setCurrentPageIndex(firstPage.globalIndex)
      setPendingJumpChapterId(null)
      void updateBook(book.id, {
        lastChapterId: firstPage.chapterId,
        lastPageIndex: firstPage.globalIndex,
      })
    }
  }, [pendingJumpChapterId, pages, book])

  const bookmarkedKeys = useMemo(() => {
    const set = new Set<string>()
    for (const b of bookmarks ?? []) {
      set.add(`${b.chapterId}:${b.chapterPageOffset}`)
    }
    return set
  }, [bookmarks])

  const handlePageFlip = useCallback(
    (newIndex: number) => {
      setCurrentPageIndex(newIndex)
      const target = pages[newIndex]
      if (target && book) {
        void updateBook(book.id, {
          lastOpenedAt: Date.now(),
          lastChapterId: target.chapterId,
          lastPageIndex: newIndex,
        })
        void updateChapter(target.chapterId, {
          lastPageIndex: target.chapterPageOffset,
        })
      }
    },
    [pages, book]
  )

  const handlePageContentChange = useCallback(
    (page: PaginatedBookPage, nextHtml: string) => {
      // Ignore stale editor updates from an epoch that already started overflowing/reflowing
      if (lockedEpochRef.current === sliceEpochRef.current) return
      const ch = chapters?.find((c) => c.id === page.chapterId)
      if (!ch) return

      const contentSliceIndex = ch.hasCoverPage
        ? page.chapterPageOffset - 1
        : page.chapterPageOffset
      if (contentSliceIndex < 0) return

      const slices = [...(liveSlicesRef.current.get(ch.id) ?? [ch.contentHtml])]
      slices[contentSliceIndex] = nextHtml
      liveSlicesRef.current.set(ch.id, slices)

      const mergedHtml = mergePaginatedPagesToHtml(slices)
      const totalChPages = slices.length + (ch.hasCoverPage ? 1 : 0)

      setLiveCountTick((t) => t + 1)
      setSaveState('saving')
      pendingSavePayloadRef.current = {
        chapterId: ch.id,
        html: mergedHtml,
        pageCount: totalChPages,
      }

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current)
      }
      saveTimerRef.current = window.setTimeout(async () => {
        const payload = pendingSavePayloadRef.current
        if (!payload) return
        pendingSavePayloadRef.current = null
        await updateChapter(payload.chapterId, {
          contentHtml: payload.html,
          pageCount: payload.pageCount,
        })
        setSaveState('saved')
      }, 450)
    },
    [chapters]
  )

  // Automatic page overflow & cross-page flow handler!
  const handlePageOverflow = useCallback(
    async (page: PaginatedBookPage, nextHtml: string, caretOffsetInPage: number) => {
      if (lockedEpochRef.current === sliceEpochRef.current) return
      const ch = chapters?.find((c) => c.id === page.chapterId)
      if (!ch) return

      const contentSliceIndex = ch.hasCoverPage
        ? page.chapterPageOffset - 1
        : page.chapterPageOffset
      if (contentSliceIndex < 0) return

      // Lock current epoch immediately so keystrokes during async DB write cannot corrupt slices
      lockedEpochRef.current = sliceEpochRef.current
      const prevSlices = [...(liveSlicesRef.current.get(ch.id) ?? [ch.contentHtml])]

      // Calculate caret global text offset inside the chapter BEFORE re-paginating
      let prefixTextLength = 0
      for (let i = 0; i < contentSliceIndex; i++) {
        prefixTextLength += htmlToPlainText(prevSlices[i] ?? '').length
        if (i < contentSliceIndex) prefixTextLength += 1
      }
      const globalChapterCaretOffset = prefixTextLength + caretOffsetInPage

      prevSlices[contentSliceIndex] = nextHtml
      const mergedHtml = mergePaginatedPagesToHtml(prevSlices)

      const repaginated = paginateHtmlToPages(mergedHtml, {
        contentWidth,
        contentHeight,
        defaultFont: ch.defaultFont,
        defaultFontSize: ch.defaultFontSize,
        lineSpacing: ch.lineSpacing,
        paragraphSpacing: ch.paragraphSpacing,
      })

      const totalChPages = repaginated.length + (ch.hasCoverPage ? 1 : 0)

      // Determine which new page slice contains the user's cursor now
      let accumulated = 0
      let targetSliceIdx = repaginated.length - 1
      let offsetInsideTarget = 0
      for (let i = 0; i < repaginated.length; i++) {
        const plainLen = htmlToPlainText(repaginated[i]).replace(/\n\n/g, ' ').length
        if (globalChapterCaretOffset <= accumulated + plainLen || i === repaginated.length - 1) {
          targetSliceIdx = i
          offsetInsideTarget = Math.max(0, globalChapterCaretOffset - accumulated)
          break
        }
        accumulated += plainLen + 1
      }

      // Find global book index for that chapter's targetSliceIdx
      const chStartGlobal = pages.findIndex((p) => p.chapterId === ch.id)
      const baseGlobal = chStartGlobal >= 0 ? chStartGlobal : currentPageIndex
      const targetGlobalIdx = baseGlobal + (ch.hasCoverPage ? 1 : 0) + targetSliceIdx

      // Cancel pending debounce and apply optimistic HTML synchronously before DB write
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      pendingSavePayloadRef.current = null
      setOptimisticHtmlMap((prev) => ({ ...prev, [ch.id]: mergedHtml }))
      setPendingCaretTarget({ globalIndex: targetGlobalIdx, charOffset: offsetInsideTarget })

      // Flip automatically if the cursor flowed onto a page on the next spread
      const visibleStart = isPortrait ? currentPageIndex : currentPageIndex - (currentPageIndex % 2)
      const visibleEnd = isPortrait ? visibleStart : visibleStart + 1
      if (targetGlobalIdx < visibleStart || targetGlobalIdx > visibleEnd) {
        const targetSpreadIdx = isPortrait ? targetGlobalIdx : targetGlobalIdx - (targetGlobalIdx % 2)
        setCurrentPageIndex(targetSpreadIdx)
        if (book) {
          void updateBook(book.id, { lastChapterId: ch.id, lastPageIndex: targetSpreadIdx })
        }
      }

      setSaveState('saving')
      await updateChapter(ch.id, {
        contentHtml: mergedHtml,
        pageCount: totalChPages,
      })
      setSaveState('saved')
    },
    [chapters, contentWidth, contentHeight, pages, currentPageIndex, isPortrait, book]
  )

  // Direct multi-page paste distributor!
  // Splits and flows pasted text across any number of forward pages seamlessly
  const handlePagePaste = useCallback(
    async (
      page: PaginatedBookPage,
      pasted: { html?: string; text?: string },
      currentHtml: string,
      caretOffsetInPage: number
    ) => {
      const ch = chapters?.find((c) => c.id === page.chapterId)
      if (!ch) return

      const contentSliceIndex = ch.hasCoverPage
        ? page.chapterPageOffset - 1
        : page.chapterPageOffset
      if (contentSliceIndex < 0) return

      let cleanPasted = ''
      if (pasted.html && pasted.html.trim().length > 0) {
        cleanPasted = sanitizePastedHtml(pasted.html)
      } else if (pasted.text && pasted.text.trim().length > 0) {
        cleanPasted = plainTextToHtmlParagraphs(pasted.text)
      }
      if (!cleanPasted || cleanPasted === '<p></p>') return

      lockedEpochRef.current = sliceEpochRef.current
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      pendingSavePayloadRef.current = null

      const prevSlices = [...(liveSlicesRef.current.get(ch.id) ?? [ch.contentHtml])]
      if (contentSliceIndex < prevSlices.length) {
        prevSlices[contentSliceIndex] = currentHtml || prevSlices[contentSliceIndex] || '<p></p>'
      } else {
        prevSlices.push(currentHtml || '<p></p>')
      }

      // Calculate global caret offset in the chapter text
      let prefixTextLength = 0
      for (let i = 0; i < contentSliceIndex; i++) {
        prefixTextLength += htmlToPlainText(prevSlices[i] ?? '').length
        if (i < contentSliceIndex) prefixTextLength += 1
      }
      const globalChapterCaretOffset = prefixTextLength + caretOffsetInPage

      // Reassemble base canonical HTML and insert clean pasted content cleanly at offset
      const baseCanonicalHtml = mergePaginatedPagesToHtml(prevSlices)
      const mergedHtml = insertHtmlAtTextOffset(baseCanonicalHtml, cleanPasted, globalChapterCaretOffset)

      // Repaginate entire chapter into pages that strictly fit the page dimensions
      const repaginated = paginateHtmlToPages(mergedHtml, {
        contentWidth,
        contentHeight,
        defaultFont: ch.defaultFont,
        defaultFontSize: ch.defaultFontSize,
        lineSpacing: ch.lineSpacing,
        paragraphSpacing: ch.paragraphSpacing,
      })

      const totalChPages = repaginated.length + (ch.hasCoverPage ? 1 : 0)

      const pastedPlainLength = htmlToPlainText(cleanPasted).length
      const targetTextOffset = globalChapterCaretOffset + pastedPlainLength

      let accumulated = 0
      let targetSliceIdx = repaginated.length - 1
      let offsetInsideTarget = 0
      for (let i = 0; i < repaginated.length; i++) {
        const plainLen = htmlToPlainText(repaginated[i]).replace(/\n\n/g, ' ').length
        if (targetTextOffset <= accumulated + plainLen || i === repaginated.length - 1) {
          targetSliceIdx = i
          offsetInsideTarget = Math.max(0, targetTextOffset - accumulated)
          break
        }
        accumulated += plainLen + 1
      }

      const chStartGlobal = pages.findIndex((p) => p.chapterId === ch.id)
      const baseGlobal = chStartGlobal >= 0 ? chStartGlobal : currentPageIndex
      const targetGlobalIdx = baseGlobal + (ch.hasCoverPage ? 1 : 0) + targetSliceIdx

      setOptimisticHtmlMap((prev) => ({ ...prev, [ch.id]: mergedHtml }))
      setPendingCaretTarget({ globalIndex: targetGlobalIdx, charOffset: offsetInsideTarget })

      // If newly created pages extend past the visible spread, turn forward!
      const visibleStart = isPortrait ? currentPageIndex : currentPageIndex - (currentPageIndex % 2)
      const visibleEnd = isPortrait ? visibleStart : visibleStart + 1
      if (targetGlobalIdx < visibleStart || targetGlobalIdx > visibleEnd) {
        const targetSpreadIdx = isPortrait ? targetGlobalIdx : targetGlobalIdx - (targetGlobalIdx % 2)
        setCurrentPageIndex(targetSpreadIdx)
        if (book) {
          void updateBook(book.id, { lastChapterId: ch.id, lastPageIndex: targetSpreadIdx })
        }
      }

      setSaveState('saving')
      await updateChapter(ch.id, {
        contentHtml: mergedHtml,
        pageCount: totalChPages,
      })
      setSaveState('saved')
    },
    [chapters, contentWidth, contentHeight, pages, currentPageIndex, isPortrait, book]
  )

  const handleAppendContentToChapter = useCallback(
    async (chapterId: string, initialHtml = '<p></p>') => {
      const ch = chapters?.find((c) => c.id === chapterId)
      if (!ch) return

      const prevSlices = [...(liveSlicesRef.current.get(ch.id) ?? [ch.contentHtml])]
      prevSlices.push(initialHtml)

      const mergedHtml = mergePaginatedPagesToHtml(prevSlices)
      const repaginated = paginateHtmlToPages(mergedHtml, {
        contentWidth,
        contentHeight,
        defaultFont: ch.defaultFont,
        defaultFontSize: ch.defaultFontSize,
        lineSpacing: ch.lineSpacing,
        paragraphSpacing: ch.paragraphSpacing,
      })

      const totalChPages = repaginated.length + (ch.hasCoverPage ? 1 : 0)
      const targetSliceIdx = repaginated.length - 1
      const chStartGlobal = pages.findIndex((p) => p.chapterId === ch.id)
      const baseGlobal = chStartGlobal >= 0 ? chStartGlobal : currentPageIndex
      const targetGlobalIdx = baseGlobal + (ch.hasCoverPage ? 1 : 0) + targetSliceIdx

      setOptimisticHtmlMap((prev) => ({ ...prev, [ch.id]: mergedHtml }))
      setPendingCaretTarget({ globalIndex: targetGlobalIdx, charOffset: 0 })

      setSaveState('saving')
      await updateChapter(ch.id, {
        contentHtml: mergedHtml,
        pageCount: totalChPages,
      })
      setSaveState('saved')
    },
    [chapters, contentWidth, contentHeight, pages, currentPageIndex]
  )

  const handleApplyChapterTypography = useCallback(
    async (changes: {
      defaultFont?: string
      defaultFontSize?: number
      lineSpacing?: number
      paragraphSpacing?: ParagraphSpacingPreset
    }) => {
      if (!activeChapter) return
      await flushPendingSave()
      setSaveState('saving')
      await updateChapter(activeChapter.id, changes)
      setSaveState('saved')
    },
    [activeChapter, flushPendingSave]
  )

  const handleBulkFormatChapterFont = useCallback(
    async (fontFamily?: string, fontSize?: number) => {
      if (!activeChapter) return
      await flushPendingSave()
      setSaveState('saving')
      const cleanedHtml = stripInlineFontStyle(
        activeChapter.contentHtml,
        Boolean(fontFamily),
        Boolean(fontSize)
      )
      await updateChapter(activeChapter.id, {
        contentHtml: cleanedHtml,
        ...(fontFamily ? { defaultFont: fontFamily } : {}),
        ...(fontSize ? { defaultFontSize: fontSize } : {}),
      })
      setSaveState('saved')
    },
    [activeChapter, flushPendingSave]
  )

  const handleToggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.()
    } else {
      await document.exitFullscreen?.()
    }
  }

  const handleToggleCurrentBookmark = async () => {
    if (!book || !currentPage) return
    const snippet = currentPage.isChapterCover
      ? currentPage.chapterTitle
      : htmlToPlainText(currentPage.html)
    await toggleBookmark({
      bookId: book.id,
      chapterId: currentPage.chapterId,
      chapterPageOffset: currentPage.chapterPageOffset,
      globalPageNumber: currentPage.pageNumber,
      snippet,
    })
  }

  if (!book || !chapters || !hasRestoredInitialPage) {
    return (
      <div className="walnut-desk-surface flex min-h-screen items-center justify-center text-[#ebd5a7]">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-[#dfb25b]" />
          <span>Opening volume from the archive...</span>
        </div>
      </div>
    )
  }

  const spreadStart = isPortrait ? currentPageIndex : currentPageIndex - (currentPageIndex % 2)
  const visibleLeftPageNum = pages[spreadStart]?.pageNumber ?? 1
  const visibleRightPageNum = !isPortrait ? pages[spreadStart + 1]?.pageNumber : undefined
  const isCurrentSpreadBookmarked =
    (pages[spreadStart] &&
      bookmarkedKeys.has(`${pages[spreadStart].chapterId}:${pages[spreadStart].chapterPageOffset}`)) ||
    (pages[spreadStart + 1] &&
      bookmarkedKeys.has(
        `${pages[spreadStart + 1].chapterId}:${pages[spreadStart + 1].chapterPageOffset}`
      ))

  return (
    <div className="walnut-desk-surface relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden">
      {/* Top Bar: Minimal Antique Study Header */}
      <header className="relative z-40 flex items-center justify-between gap-2 border-b border-[#b8862d]/20 bg-[#120a05]/82 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              await flushPendingSave()
              onBackToLibrary()
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#b8862d]/35 bg-[#24140a] px-2.5 py-1.5 text-xs font-medium text-[#f2ddb2] transition-colors hover:border-[#dfb25b] hover:bg-[#351e0f]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#dfb25b]" />
            <span className="hidden sm:inline">Library</span>
          </button>

          <div className="min-w-0">
            <h1
              className="truncate text-sm font-semibold tracking-wide text-[#f7e2b5] sm:text-base"
              style={{ fontFamily: "'Cinzel', Georgia, serif" }}
            >
              {book.title}
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-[#bea16e]">
              <span className="truncate">{activeChapter?.title}</span>
              <span className="opacity-40">•</span>
              {saveState === 'saving' ? (
                <span className="flex items-center gap-1 text-[#e8ba62]">
                  <Loader2 className="h-3 w-3 animate-spin" /> Saving...
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[#92c47d]">
                  <CheckCircle2 className="h-3 w-3" /> Saved
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Mode & Utility Controls */}
        <div className="flex items-center gap-1.5">
          {/* Edit / Reading Mode Toggle */}
          <button
            type="button"
            onClick={async () => {
              await flushPendingSave()
              setIsReadingMode((v) => !v)
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
              isReadingMode
                ? 'border-[#dfb25b] bg-[#6f151c] text-[#ffe8ba] shadow-md'
                : 'border-[#b8862d]/35 bg-[#24140a] text-[#ecd5a7] hover:border-[#dfb25b]'
            }`}
          >
            {isReadingMode ? (
              <>
                <Edit3 className="h-3.5 w-3.5" />
                <span>Editing Mode</span>
              </>
            ) : (
              <>
                <BookOpen className="h-3.5 w-3.5 text-[#dfb25b]" />
                <span>Reading Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('chapters')
              setIsDrawerOpen((v) => (drawerTab === 'chapters' ? !v : true))
            }}
            title="Chapters & Table of Contents"
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
              isDrawerOpen && drawerTab === 'chapters'
                ? 'border-[#dfb25b] bg-[#3a2210] text-[#ffe5ae]'
                : 'border-[#b8862d]/30 bg-[#24140a] text-[#e7cf9e] hover:border-[#dfb25b]'
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Chapters</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('bookmarks')
              setIsDrawerOpen((v) => (drawerTab === 'bookmarks' ? !v : true))
            }}
            title="Bookmarks"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs sm:flex ${
              isDrawerOpen && drawerTab === 'bookmarks'
                ? 'border-[#dfb25b] bg-[#3a2210] text-[#ffe5ae]'
                : 'border-[#b8862d]/30 bg-[#24140a] text-[#e7cf9e] hover:border-[#dfb25b]'
            }`}
          >
            <BookmarkIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('notes')
              setIsDrawerOpen((v) => (drawerTab === 'notes' ? !v : true))
            }}
            title="Personal Margin Notes"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs sm:flex ${
              isDrawerOpen && drawerTab === 'notes'
                ? 'border-[#dfb25b] bg-[#3a2210] text-[#ffe5ae]'
                : 'border-[#b8862d]/30 bg-[#24140a] text-[#e7cf9e] hover:border-[#dfb25b]'
            }`}
          >
            <StickyNote className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('search')
              setIsDrawerOpen((v) => (drawerTab === 'search' ? !v : true))
            }}
            title="Search Inside Book"
            className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs ${
              isDrawerOpen && drawerTab === 'search'
                ? 'border-[#dfb25b] bg-[#3a2210] text-[#ffe5ae]'
                : 'border-[#b8862d]/30 bg-[#24140a] text-[#e7cf9e] hover:border-[#dfb25b]'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          {/* Light Parchment / Dark Candlelight Reading Mode Toggle */}
          <button
            type="button"
            onClick={() =>
              void setReadingTheme(readingTheme === 'parchment' ? 'night' : 'parchment')
            }
            title={
              readingTheme === 'parchment'
                ? 'Switch to Dark Night Reading Mode'
                : 'Switch to Vintage Parchment Mode'
            }
            className="flex items-center justify-center rounded-lg border border-[#b8862d]/30 bg-[#24140a] p-1.5 text-[#e7cf9e] hover:border-[#dfb25b]"
          >
            {readingTheme === 'parchment' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#f4ca71]" />
            )}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={isFullscreen ? 'Exit Full Screen' : 'Full Screen Reading'}
            className="hidden items-center justify-center rounded-lg border border-[#b8862d]/30 bg-[#24140a] p-1.5 text-[#e7cf9e] hover:border-[#dfb25b] sm:flex"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Compact Formatting Toolbar (hidden cleanly in Reading Mode!) */}
      {!isReadingMode && (
        <div className="px-3 pt-2">
          <BookEditorToolbar
            editor={activeEditor}
            activeChapter={activeChapter}
            chapterWords={activeChapterLiveCounts.words}
            chapterChars={activeChapterLiveCounts.characters}
            onApplyChapterTypography={handleApplyChapterTypography}
            onBulkFormatChapterFont={handleBulkFormatChapterFont}
          />
        </div>
      )}

      {/* Center Stage: Open Antique Book on the Dark Wooden Table */}
      <main className="relative flex flex-1 items-center justify-center px-2 py-1.5">
        {!isPortrait ? (
          /* Desktop/Tablet Reference-Matched 16:9 Antique Desk & Book Cradle */
          <div
            className="relative flex items-center justify-center overflow-visible"
            style={{ width: stageW, height: stageH }}
          >
            {/* Exact Reference Scene Layer (dark wooden table, brass lantern, compass, fountain pen,
                stacked antique books, armillary sphere, leather cover, brass corners & burgundy ribbon) */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{
                backgroundImage: 'url(/assets/antique-book-desk.jpg)',
                backgroundSize: '100% 100%',
                backgroundPosition: 'center',
              }}
            />
            {/* Soft perimeter vignette ensuring seamless blending into walnut desk surface without CSS mask bugs */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                boxShadow: 'inset 0 0 50px 15px rgba(16, 9, 5, 0.75)',
              }}
            />

            {/* Subtle warm lantern light aura over the left lantern */}
            <div
              className="lantern-ambient-glow pointer-events-none absolute top-[26%] left-[-1%] h-[34%] w-[16%] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(255, 194, 82, 0.32) 0%, rgba(235, 134, 28, 0.1) 50%, transparent 75%)',
              }}
            />

            {/* Live Interactive 3D FlipBook aligned precisely inside the antique book cradle */}
            <div
              className="absolute z-20"
              style={{
                left: `${((stageW - pageWidth * 2) / 2)}px`,
                top: `${Math.round(stageH * 0.0445)}px`,
                width: pageWidth * 2,
                height: pageHeight,
              }}
            >
              <FlipBookStage
                pages={pages}
                currentPageIndex={currentPageIndex}
                isReadingMode={isReadingMode}
                readingTheme={readingTheme}
                pageWidth={pageWidth}
                pageHeight={pageHeight}
                isPortrait={false}
                bookmarkedKeys={bookmarkedKeys}
                pendingCaretTarget={pendingCaretTarget}
                onClearPendingCaret={() => setPendingCaretTarget(null)}
                onPageFlip={handlePageFlip}
                onFocusEditor={(ed, p) => {
                  setActiveEditor(ed)
                  setFocusedPage(p)
                }}
                onPageContentChange={handlePageContentChange}
                onPageOverflow={handlePageOverflow}
                onPagePaste={handlePagePaste}
                onAppendContentToChapter={handleAppendContentToChapter}
                onToggleBookmark={(p) => {
                  const snippet = p.isChapterCover ? p.chapterTitle : htmlToPlainText(p.html)
                  void toggleBookmark({
                    bookId: book.id,
                    chapterId: p.chapterId,
                    chapterPageOffset: p.chapterPageOffset,
                    globalPageNumber: p.pageNumber,
                    snippet,
                  })
                }}
                flipHandleRef={flipHandleRef}
              />
            </div>

            {/* Interactive Burgundy Ribbon Bookmark Button tucked cleanly over the bottom center ribbon */}
            <button
              type="button"
              onClick={() => void handleToggleCurrentBookmark()}
              title="Click burgundy ribbon to bookmark this spread"
              className="absolute bottom-[1%] left-1/2 z-30 h-[10%] w-[4.2%] -translate-x-1/2 cursor-pointer rounded-b opacity-0 transition-opacity hover:bg-[#ffcf78]/15 hover:opacity-100"
            />
          </div>
        ) : (
          /* Mobile / Portrait Responsive Single-Page Antique Leather Frame */
          <div className="relative flex flex-col items-center">
            <div
              className="relative rounded-xl border-4 border-[#3a0d12] p-2 shadow-[0_18px_45px_rgba(0,0,0,0.85)]"
              style={{
                background: 'linear-gradient(145deg, #4b1218 0%, #26070b 100%)',
              }}
            >
              <FlipBookStage
                pages={pages}
                currentPageIndex={currentPageIndex}
                isReadingMode={isReadingMode}
                readingTheme={readingTheme}
                pageWidth={pageWidth}
                pageHeight={pageHeight}
                isPortrait={true}
                bookmarkedKeys={bookmarkedKeys}
                pendingCaretTarget={pendingCaretTarget}
                onClearPendingCaret={() => setPendingCaretTarget(null)}
                onPageFlip={handlePageFlip}
                onFocusEditor={(ed, p) => {
                  setActiveEditor(ed)
                  setFocusedPage(p)
                }}
                onPageContentChange={handlePageContentChange}
                onPageOverflow={handlePageOverflow}
                onPagePaste={handlePagePaste}
                onAppendContentToChapter={handleAppendContentToChapter}
                onToggleBookmark={(p) => {
                  const snippet = p.isChapterCover ? p.chapterTitle : htmlToPlainText(p.html)
                  void toggleBookmark({
                    bookId: book.id,
                    chapterId: p.chapterId,
                    chapterPageOffset: p.chapterPageOffset,
                    globalPageNumber: p.pageNumber,
                    snippet,
                  })
                }}
                flipHandleRef={flipHandleRef}
              />
            </div>
            {/* Hanging Burgundy Ribbon Bookmark */}
            <button
              type="button"
              onClick={() => void handleToggleCurrentBookmark()}
              title="Bookmark current page"
              className="h-8 w-7 shadow-lg"
              style={{
                background: 'linear-gradient(180deg, #8b1922 0%, #5e0c13 100%)',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)',
                borderLeft: '1px solid rgba(226, 179, 89, 0.55)',
                borderRight: '1px solid rgba(226, 179, 89, 0.55)',
              }}
            />
          </div>
        )}
      </main>

      {/* Bottom Page Navigation & Jump-to-Page Pill */}
      <footer className="relative z-40 flex items-center justify-center pb-2.5 pt-1">
        <div className="flex items-center gap-2 rounded-full border border-[#b8862d]/40 bg-[#180e07]/90 px-3 py-1.5 text-xs text-[#f2ddb2] shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md">
          <button
            type="button"
            disabled={currentPageIndex === 0}
            onClick={() => flipHandleRef.current?.flipPrev()}
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#edd4a0] transition-colors hover:bg-[#361e0e] disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4 text-[#dfb25b]" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          <div className="flex items-center gap-1.5 border-x border-[#b8862d]/25 px-3">
            <span className="text-[#c6aa74]">Page</span>
            <span className="font-semibold text-[#ffe5b0]">
              {visibleRightPageNum ? `${visibleLeftPageNum}–${visibleRightPageNum}` : visibleLeftPageNum}
            </span>
            <span className="text-[#a58b5b]">of {pages.length}</span>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const targetNum = parseInt(jumpInput, 10)
                if (Number.isFinite(targetNum) && targetNum >= 1 && targetNum <= pages.length) {
                  flipHandleRef.current?.flipToPage(targetNum - 1)
                  setJumpInput('')
                }
              }}
              className="ml-1.5 flex items-center"
            >
              <input
                type="number"
                min={1}
                max={pages.length}
                placeholder="Go"
                title="Type page number and press Enter to jump"
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                className="w-11 rounded border border-[#b8862d]/30 bg-[#25150a] px-1.5 py-0.5 text-center text-[11px] text-[#f4dfb7] placeholder-[#9b8051] focus:border-[#dfb25b] focus:outline-none"
              />
            </form>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleCurrentBookmark()}
            title="Bookmark this page"
            className={`rounded-full p-1 transition-colors ${
              isCurrentSpreadBookmarked
                ? 'bg-[#7e151d] text-[#ffe3a8]'
                : 'text-[#bfa26e] hover:bg-[#361e0e] hover:text-[#ffe3a8]'
            }`}
          >
            <BookmarkIcon
              className="h-3.5 w-3.5"
              fill={isCurrentSpreadBookmarked ? 'currentColor' : 'none'}
            />
          </button>

          <button
            type="button"
            disabled={currentPageIndex >= pages.length - (isPortrait ? 1 : 2)}
            onClick={() => flipHandleRef.current?.flipNext()}
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#edd4a0] transition-colors hover:bg-[#361e0e] disabled:opacity-30"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4 text-[#dfb25b]" />
          </button>
        </div>
      </footer>

      {/* Collapsible Chapter / Bookmarks / Notes / Search Drawer */}
      <ChapterDrawer
        isOpen={isDrawerOpen}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        onClose={() => setIsDrawerOpen(false)}
        bookTitle={book.title}
        chapters={chapters}
        activeChapterId={activeChapter?.id ?? ''}
        currentGlobalPageNumber={currentPage?.pageNumber ?? 1}
        pages={pages}
        bookmarks={bookmarks ?? []}
        notes={notes ?? []}
        onSelectChapter={(ch) => {
          const chPages = pages.filter((p) => p.chapterId === ch.id)
          if (chPages.length > 0) {
            const offset = Math.min(ch.lastPageIndex || 0, chPages.length - 1)
            const target = chPages[offset] ?? chPages[0]
            flipHandleRef.current?.flipToPage(target.globalIndex)
          }
        }}
        onAddChapter={async (title, desc, hasCover) => {
          await flushPendingSave()
          const created = await addChapter(book.id, title, desc, hasCover)
          setPendingJumpChapterId(created.id)
          void updateBook(book.id, { lastChapterId: created.id })
        }}
        onRenameChapter={(id, title, desc) => void updateChapter(id, { title, description: desc })}
        onToggleChapterCover={(id, hasCoverPage) => void updateChapter(id, { hasCoverPage })}
        onDeleteChapter={(id) => void deleteChapter(id)}
        onReorderChapter={async (id, dir) => {
          const ids = chapters.map((c) => c.id)
          const idx = ids.indexOf(id)
          const swapIdx = dir === 'up' ? idx - 1 : idx + 1
          if (idx === -1 || swapIdx < 0 || swapIdx >= ids.length) return
          const next = [...ids]
          ;[next[idx], next[swapIdx]] = [next[swapIdx], next[idx]]
          await reorderChapters(book.id, next)
        }}
        onMoveChapterContent={async (srcId, tgtId) => {
          await flushPendingSave()
          await moveContentBetweenChapters(srcId, tgtId, 'append')
        }}
        onJumpToPage={(globalIdx) => {
          flipHandleRef.current?.flipToPage(globalIdx)
        }}
        onToggleCurrentBookmark={() => void handleToggleCurrentBookmark()}
        onDeleteBookmark={(id) => void db.bookmarks.delete(id)}
        onAddNote={(title, body) =>
          void addPersonalNote({
            bookId: book.id,
            chapterId: activeChapter?.id,
            pageNumber: currentPage?.pageNumber,
            title,
            body,
          })
        }
        onDeleteNote={(id) => void deletePersonalNote(id)}
        onExportChapter={(ch: Chapter, format) => {
          if (format === 'txt') exportChapterAsTxt(book.title, ch.title, ch.contentHtml)
          if (format === 'md') exportChapterAsMarkdown(book.title, ch.title, ch.contentHtml)
          if (format === 'pdf')
            exportChapterAsPdf(book.title, ch.title, ch.description, ch.contentHtml)
        }}
        onImportChapterFile={async (file) => {
          const parsed = await parseImportedDocumentFile(file)
          await addChapter(book.id, parsed.title, '', true, parsed.html)
        }}
      />
    </div>
  )
}
