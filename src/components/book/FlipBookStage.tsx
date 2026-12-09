import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { PageFlip, type FlippingState } from 'page-flip'
import type { Editor } from '@tiptap/react'
import { Bookmark as BookmarkIcon } from 'lucide-react'
import { PARAGRAPH_SPACING_MAP } from '../../constants/typography'
import type { PaginatedBookPage, ReadingTheme } from '../../types/library'
import { buildFlipPageHtmlMarkup } from './PageOrnament'
import { computeContentDimensions, PAGE_PADDING } from './pageLayout'
import { SinglePageEditor } from './SinglePageEditor'

export interface FlipBookHandle {
  flipNext: () => void
  flipPrev: () => void
  flipToPage: (index: number) => void
  turnToPageInstant: (index: number) => void
}

interface FlipBookStageProps {
  pages: PaginatedBookPage[]
  currentPageIndex: number
  isReadingMode: boolean
  readingTheme: ReadingTheme
  pageWidth: number
  pageHeight: number
  isPortrait: boolean
  bookmarkedKeys: Set<string>
  pendingCaretTarget: { globalIndex: number; charOffset: number } | null
  onClearPendingCaret: () => void
  onPageFlip: (newIndex: number) => void
  onFocusEditor: (editor: Editor, page: PaginatedBookPage) => void
  onPageContentChange: (
    page: PaginatedBookPage,
    nextHtml: string,
    isOverflowing: boolean,
    caretOffset: number
  ) => void
  onPageOverflow: (page: PaginatedBookPage, nextHtml: string, caretOffset: number) => void
  onPagePaste?: (
    page: PaginatedBookPage,
    pasted: { html?: string; text?: string },
    currentHtml: string,
    caretOffset: number
  ) => void
  onAppendContentToChapter?: (chapterId: string, initialHtml?: string) => void
  onToggleBookmark: (page: PaginatedBookPage) => void
  flipHandleRef: React.MutableRefObject<FlipBookHandle | null>
}

function createSheetNode(
  page: PaginatedBookPage | null,
  side: 'left' | 'right',
  theme: ReadingTheme,
  isBookmarked: boolean,
  pageNumber: number
): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'book-sheet'
  el.style.backgroundColor = theme === 'night' ? '#1c1510' : '#eedbb7'
  el.style.backfaceVisibility = 'hidden'
  el.style.setProperty('-webkit-backface-visibility', 'hidden')
  el.style.width = '100%'
  el.style.height = '100%'
  el.style.overflow = 'hidden'
  el.dataset.globalIndex = page ? String(page.globalIndex) : 'endleaf'

  const paddingLeft = side === 'left' ? PAGE_PADDING.outer : PAGE_PADDING.inner
  const paddingRight = side === 'left' ? PAGE_PADDING.inner : PAGE_PADDING.outer

  if (!page) {
    el.innerHTML = buildFlipPageHtmlMarkup({
      side,
      theme,
      pageNumber,
      headerTitle: '',
      isBookmarked: false,
      isChapterCover: false,
      bodyHtml:
        '<div style="height:100%;display:flex;align-items:center;justify-content:center;opacity:0.35;font-style:italic;font-size:13px;">— End of Volume —</div>',
      defaultFont: "'EB Garamond', Georgia, serif",
      defaultFontSize: 15,
      lineSpacing: 1.6,
      paragraphGapEm: '0.75em',
      paddingTop: PAGE_PADDING.top,
      paddingBottom: PAGE_PADDING.bottom,
      paddingLeft,
      paddingRight,
    })
    return el
  }

  el.innerHTML = buildFlipPageHtmlMarkup({
    side,
    theme,
    pageNumber: page.pageNumber,
    headerTitle: page.chapterTitle,
    isBookmarked,
    isChapterCover: page.isChapterCover,
    chapterRomanNumeral: page.chapterRomanNumeral,
    chapterTitle: page.chapterTitle,
    chapterDescription: page.chapterDescription,
    bodyHtml: page.html,
    defaultFont: page.defaultFont,
    defaultFontSize: page.defaultFontSize,
    lineSpacing: page.lineSpacing,
    paragraphGapEm: PARAGRAPH_SPACING_MAP[page.paragraphSpacing]?.em ?? '0.75em',
    paddingTop: PAGE_PADDING.top,
    paddingBottom: PAGE_PADDING.bottom,
    paddingLeft,
    paddingRight,
  })
  return el
}

export const FlipBookStage: React.FC<FlipBookStageProps> = ({
  pages,
  currentPageIndex,
  isReadingMode,
  readingTheme,
  pageWidth,
  pageHeight,
  isPortrait,
  bookmarkedKeys,
  pendingCaretTarget,
  onClearPendingCaret,
  onPageFlip,
  onFocusEditor,
  onPageContentChange,
  onPageOverflow,
  onPagePaste,
  onAppendContentToChapter,
  onToggleBookmark,
  flipHandleRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pageFlipRef = useRef<PageFlip | null>(null)
  const sheetNodesRef = useRef<HTMLDivElement[]>([])
  const [flipState, setFlipState] = useState<FlippingState>('read')
  const [isPointerDown, setIsPointerDown] = useState(false)

  useEffect(() => {
    const handleUp = () => setIsPointerDown(false)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('mouseup', handleUp)
    window.addEventListener('touchend', handleUp)
    return () => {
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('mouseup', handleUp)
      window.removeEventListener('touchend', handleUp)
    }
  }, [])

  const pagesRef = useRef(pages)
  pagesRef.current = pages
  const onPageFlipRef = useRef(onPageFlip)
  onPageFlipRef.current = onPageFlip
  const currentIdxRef = useRef(currentPageIndex)
  currentIdxRef.current = currentPageIndex

  // Pad odd pages with an endleaf sheet in 2-page landscape spread mode
  const paddedLength = !isPortrait && pages.length % 2 === 1 ? pages.length + 1 : pages.length

  const buildAllSheetNodes = useMemo(
    () => () => {
      const nodes: HTMLDivElement[] = []
      for (let i = 0; i < paddedLength; i++) {
        const page = pages[i] ?? null
        const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right'
        const isBm = page
          ? bookmarkedKeys.has(`${page.chapterId}:${page.chapterPageOffset}`)
          : false
        nodes.push(createSheetNode(page, side, readingTheme, isBm, i + 1))
      }
      return nodes
    },
    [pages, paddedLength, readingTheme, bookmarkedKeys]
  )

  // Signature that requires refreshing PageFlip HTML sheets (structure, page count, theme, bookmarks, dimensions)
  const layoutSignature = `${pageWidth}x${pageHeight}:${isPortrait ? 'P' : 'L'}:${isReadingMode ? 'R' : 'E'}`
  const contentSignature = useMemo(
    () =>
      `${readingTheme}|${Array.from(bookmarkedKeys).sort().join(',')}|` +
      pages
        .map(
          (p) =>
            `${p.chapterId}:${p.chapterPageOffset}:${p.isChapterCover ? 'C' : 'B'}:${p.defaultFont}:${p.defaultFontSize}:${p.lineSpacing}:${p.paragraphSpacing}:${p.html.length}`
        )
        .join(';'),
    [pages, readingTheme, bookmarkedKeys]
  )

  const lastInitLayoutRef = useRef<string>('')
  const lastContentSigRef = useRef<string>('')

  // Initialize / recreate PageFlip when dimensions, portrait/landscape, or editing/reading click mode changes
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    if (pageFlipRef.current) {
      try {
        pageFlipRef.current.destroy()
      } catch {
        // Ignore cleanup errors
      }
      pageFlipRef.current = null
    }
    container.innerHTML = ''

    const host = document.createElement('div')
    container.appendChild(host)

    const sheets = buildAllSheetNodes()
    sheetNodesRef.current = sheets

    const startIdx = Math.max(0, Math.min(currentIdxRef.current, Math.max(0, sheets.length - 1)))

    const pf = new PageFlip(host, {
      width: pageWidth,
      height: pageHeight,
      size: 'fixed',
      startPage: startIdx,
      showCover: false,
      usePortrait: isPortrait,
      drawShadow: true,
      maxShadowOpacity: 0.58,
      flippingTime: 620,
      showPageCorners: true,
      useMouseEvents: true,
      disableFlipByClick: !isReadingMode,
      clickEventForward: true,
      swipeDistance: 28,
      mobileScrollSupport: false,
    })

    pf.on('flip', (e) => {
      const idx = typeof e.data === 'number' ? e.data : parseInt(String(e.data), 10)
      if (!Number.isNaN(idx)) {
        onPageFlipRef.current(idx)
      }
    })

    pf.on('changeState', (e) => {
      const st = String(e.data) as FlippingState
      setFlipState(st)
    })

    pf.loadFromHTML(sheets)
    pageFlipRef.current = pf
    lastInitLayoutRef.current = layoutSignature
    lastContentSigRef.current = contentSignature
    setFlipState('read')

    return () => {
      try {
        pf.destroy()
      } catch {
        // Ignore
      }
      pageFlipRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutSignature])

  // Update PageFlip sheets smoothly when chapter/page structure, theme, or bookmarks change
  useEffect(() => {
    const pf = pageFlipRef.current
    if (!pf) return
    if (lastContentSigRef.current === contentSignature) return
    lastContentSigRef.current = contentSignature

    const prevIdx = pf.getCurrentPageIndex()
    const sheets = buildAllSheetNodes()
    sheetNodesRef.current = sheets
    pf.updateFromHtml(sheets)

    const targetIdx = Math.max(0, Math.min(currentIdxRef.current, Math.max(0, sheets.length - 1)))
    if (pf.getCurrentPageIndex() !== targetIdx || prevIdx >= sheets.length) {
      pf.turnToPage(targetIdx)
    }
  }, [contentSignature, buildAllSheetNodes])

  // Sync external currentPageIndex jumps (e.g., from Chapter drawer, TOC, Jump-to-page, Search)
  useEffect(() => {
    const pf = pageFlipRef.current
    if (!pf) return
    const pfIdx = pf.getCurrentPageIndex()
    const clamped = Math.max(0, Math.min(currentPageIndex, Math.max(0, sheetNodesRef.current.length - 1)))
    // In landscape mode PageFlip anchors on even indices
    const normalizedCurrent = isPortrait ? clamped : clamped - (clamped % 2)
    const normalizedPf = isPortrait ? pfIdx : pfIdx - (pfIdx % 2)
    if (normalizedCurrent !== normalizedPf) {
      pf.turnToPage(normalizedCurrent)
    }
  }, [currentPageIndex, isPortrait])

  useImperativeHandle(
    flipHandleRef,
    () => ({
      flipNext: () => {
        pageFlipRef.current?.flipNext('bottom')
      },
      flipPrev: () => {
        pageFlipRef.current?.flipPrev('bottom')
      },
      flipToPage: (index: number) => {
        const clamped = Math.max(0, Math.min(index, Math.max(0, sheetNodesRef.current.length - 1)))
        pageFlipRef.current?.flip(clamped, 'bottom')
      },
      turnToPageInstant: (index: number) => {
        const clamped = Math.max(0, Math.min(index, Math.max(0, sheetNodesRef.current.length - 1)))
        pageFlipRef.current?.turnToPage(clamped)
      },
    }),
    [flipHandleRef]
  )

  const { contentWidth, contentHeight } = computeContentDimensions(pageWidth, pageHeight)

  // Determine which pages are currently visible on the stationary spread
  const spreadStart = isPortrait ? currentPageIndex : currentPageIndex - (currentPageIndex % 2)
  const leftPage = pages[spreadStart] ?? null
  const rightPage = !isPortrait ? pages[spreadStart + 1] ?? null : null
  const isAnimating = flipState === 'flipping' || flipState === 'user_fold'
  const isTransitioning = isAnimating || isPointerDown

  // Hide static PageFlip prose on active stationary pages while live TipTap overlays are mounted
  // so there is zero double-text and zero background patch seam!
  useEffect(() => {
    const activeSet = new Set<number>()
    if (!isReadingMode && !isTransitioning) {
      activeSet.add(spreadStart)
      if (!isPortrait) activeSet.add(spreadStart + 1)
    }
    sheetNodesRef.current.forEach((node, idx) => {
      const prose = node.querySelector<HTMLElement>('.parchment-prose')
      if (prose) {
        prose.style.opacity = activeSet.has(idx) ? '0' : '1'
      }
    })
  }, [isReadingMode, isTransitioning, spreadStart, isPortrait, pages])

  const renderLivePageOverlay = (page: PaginatedBookPage | null, side: 'left' | 'right') => {
    if (isReadingMode || isTransitioning || !page) return null
    const paddingLeft = side === 'left' ? PAGE_PADDING.outer : PAGE_PADDING.inner
    const isBookmarked = bookmarkedKeys.has(`${page.chapterId}:${page.chapterPageOffset}`)

    const overlayStyle: React.CSSProperties = isPortrait
      ? {
          left: 0,
          width: pageWidth,
          top: 0,
          height: pageHeight,
        }
      : side === 'left'
      ? {
          left: 0,
          width: pageWidth,
          top: 0,
          height: pageHeight,
        }
      : {
          left: pageWidth,
          width: pageWidth,
          top: 0,
          height: pageHeight,
        }

    return (
      <div
        key={`overlay-${side}-${page.chapterId}-${page.chapterPageOffset}`}
        className="pointer-events-none absolute z-20"
        style={overlayStyle}
      >
        {/* Subtle bookmark quick-toggle pill in upper outer corner */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggleBookmark(page)
          }}
          title={isBookmarked ? 'Remove bookmark from this page' : 'Bookmark this page'}
          className={`pointer-events-auto absolute top-4 z-30 flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
            side === 'left' ? 'left-4' : 'right-4'
          } ${
            isBookmarked
              ? 'border-[#e4ba67]/70 bg-[#7e151d] text-[#f9dca0] shadow-md'
              : 'border-transparent bg-transparent text-[#8b6325]/45 hover:border-[#b88a38]/40 hover:bg-[#3a220e]/25 hover:text-[#a87828]'
          }`}
        >
          <BookmarkIcon className="h-3.5 w-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
        </button>

        {/* Outer edge click-to-turn strip (left edge turns back, right edge turns forward) */}
        <button
          type="button"
          aria-label={side === 'left' ? 'Turn to previous page' : 'Turn to next page'}
          title={side === 'left' ? 'Click outer margin to turn back' : 'Click outer margin to turn forward'}
          onClick={(e) => {
            e.stopPropagation()
            if (side === 'left') {
              pageFlipRef.current?.flipPrev('bottom')
            } else {
              pageFlipRef.current?.flipNext('bottom')
            }
          }}
          className={`pointer-events-auto absolute top-14 bottom-14 z-10 w-[24px] cursor-pointer opacity-0 transition-opacity hover:opacity-100 ${
            side === 'left' ? 'left-0' : 'right-0'
          }`}
          style={{
            background:
              side === 'left'
                ? 'linear-gradient(to right, rgba(212,163,68,0.16), transparent)'
                : 'linear-gradient(to left, rgba(212,163,68,0.16), transparent)',
          }}
        />

        {/* If this is an illuminated Chapter Opening Page, show subtle edit hint rather than covering cover layout */}
        {!page.isChapterCover && (
          <div
            className="pointer-events-auto absolute"
            style={{
              top: PAGE_PADDING.top,
              left: paddingLeft,
              width: contentWidth,
              height: contentHeight,
              backgroundColor: 'transparent',
            }}
          >
            <SinglePageEditor
              pageKey={`${page.chapterId}:${page.chapterPageOffset}`}
              html={page.html}
              contentWidth={contentWidth}
              contentHeight={contentHeight}
              defaultFont={page.defaultFont}
              defaultFontSize={page.defaultFontSize}
              lineSpacing={page.lineSpacing}
              paragraphSpacing={page.paragraphSpacing}
              theme={readingTheme}
              placeholder={
                page.globalIndex === 0
                  ? 'Click anywhere inside this parchment page and start writing, or paste with Ctrl + V...'
                  : 'Continue writing on this page...'
              }
              pendingCaretOffset={
                pendingCaretTarget && pendingCaretTarget.globalIndex === page.globalIndex
                  ? pendingCaretTarget.charOffset
                  : null
              }
              onConsumedPendingCaret={onClearPendingCaret}
              onFocusEditor={(ed) => onFocusEditor(ed, page)}
              onContentChange={(_key, nextHtml, isOverflowing, caretOffset) => {
                // Keep PageFlip's underlying static sheet text synced live so 3D curls show current text!
                const sheetNode = sheetNodesRef.current[page.globalIndex]
                const proseNode = sheetNode?.querySelector('.parchment-prose')
                if (proseNode && proseNode.innerHTML !== nextHtml) {
                  proseNode.innerHTML = nextHtml
                }
                onPageContentChange(page, nextHtml, isOverflowing, caretOffset)
              }}
              onOverflowTrigger={(_key, nextHtml, caretOffset) => {
                onPageOverflow(page, nextHtml, caretOffset)
              }}
              onPasteTrigger={(_key, pasted, currentHtml, caretOffset) => {
                onPagePaste?.(page, pasted, currentHtml, caretOffset)
              }}
            />
          </div>
        )}
      </div>
    )
  }

  const renderEmptyRightPageOverlay = () => {
    if (isReadingMode || isTransitioning || isPortrait || rightPage || !leftPage) return null

    const paddingLeft = PAGE_PADDING.inner

    return (
      <div
        key={`overlay-empty-right-${leftPage.chapterId}`}
        className="pointer-events-none absolute z-20"
        style={{
          left: pageWidth,
          width: pageWidth,
          top: 0,
          height: pageHeight,
        }}
      >
        <div
          className="pointer-events-auto absolute cursor-text"
          style={{
            top: PAGE_PADDING.top,
            left: paddingLeft,
            width: contentWidth,
            height: contentHeight,
          }}
          onClick={() => {
            onAppendContentToChapter?.(leftPage.chapterId, '<p></p>')
          }}
          onPaste={(e) => {
            const clipboard = e.clipboardData
            if (!clipboard) return
            const pastedHtml = clipboard.getData('text/html')
            const pastedText = clipboard.getData('text/plain')
            if (!pastedHtml && !pastedText) return
            e.preventDefault()
            e.stopPropagation()
            const virtualPage: PaginatedBookPage = {
              ...leftPage,
              globalIndex: leftPage.globalIndex + 1,
              pageNumber: leftPage.pageNumber + 1,
              chapterPageOffset: leftPage.chapterPageOffset + 1,
              html: '',
              side: 'right',
            }
            onPagePaste?.(virtualPage, { html: pastedHtml, text: pastedText }, '', 0)
          }}
        >
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center select-none opacity-45 transition-opacity hover:opacity-85">
            <span
              className="text-xs italic tracking-wide"
              style={{
                fontFamily: leftPage.defaultFont,
                color: readingTheme === 'night' ? 'rgba(232, 206, 155, 0.55)' : 'rgba(88, 56, 26, 0.55)',
              }}
            >
              Click anywhere on this page or paste (Ctrl + V) to write...
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="relative select-none"
      style={{
        width: isPortrait ? pageWidth : pageWidth * 2,
        height: pageHeight,
      }}
    >
      {/* PageFlip 3D Canvas/HTML Mount */}
      <div
        ref={containerRef}
        onPointerDown={() => setIsPointerDown(true)}
        className="relative z-10 h-full w-full"
        style={{
          filter:
            readingTheme === 'night'
              ? 'drop-shadow(0 12px 28px rgba(0,0,0,0.85))'
              : 'drop-shadow(0 10px 22px rgba(24,11,3,0.45))',
        }}
      />

      {/* Central Spine Gutter Depth Shadow Overlay (fixed over the central fold) */}
      {!isPortrait && (
        <div
          className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-30 w-10 -translate-x-1/2"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(28,13,3,0.22) 32%, rgba(16,7,2,0.48) 50%, rgba(28,13,3,0.22) 68%, transparent 100%)',
          }}
        />
      )}

      {/* Reading Mode Bookmark Toggle Buttons */}
      {isReadingMode && !isAnimating && (
        <>
          {leftPage && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onToggleBookmark(leftPage)
              }}
              title="Bookmark Left Page"
              className={`absolute top-4 left-4 z-30 flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                bookmarkedKeys.has(`${leftPage.chapterId}:${leftPage.chapterPageOffset}`)
                  ? 'border-[#e4ba67]/70 bg-[#7e151d] text-[#f9dca0] shadow-md'
                  : 'border-transparent text-[#8b6325]/45 hover:border-[#b88a38]/40 hover:bg-[#3a220e]/25 hover:text-[#a87828]'
              }`}
            >
              <BookmarkIcon
                className="h-3.5 w-3.5"
                fill={
                  bookmarkedKeys.has(`${leftPage.chapterId}:${leftPage.chapterPageOffset}`)
                    ? 'currentColor'
                    : 'none'
                }
              />
            </button>
          )}
          {rightPage && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onToggleBookmark(rightPage)
              }}
              title="Bookmark Right Page"
              className={`absolute top-4 right-4 z-30 flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                bookmarkedKeys.has(`${rightPage.chapterId}:${rightPage.chapterPageOffset}`)
                  ? 'border-[#e4ba67]/70 bg-[#7e151d] text-[#f9dca0] shadow-md'
                  : 'border-transparent text-[#8b6325]/45 hover:border-[#b88a38]/40 hover:bg-[#3a220e]/25 hover:text-[#a87828]'
              }`}
            >
              <BookmarkIcon
                className="h-3.5 w-3.5"
                fill={
                  bookmarkedKeys.has(`${rightPage.chapterId}:${rightPage.chapterPageOffset}`)
                    ? 'currentColor'
                    : 'none'
                }
              />
            </button>
          )}
        </>
      )}

      {/* Live Editable TipTap Overlays (only visible in Editing Mode while stationary) */}
      {renderLivePageOverlay(leftPage, isPortrait ? (leftPage?.side ?? 'right') : 'left')}
      {renderLivePageOverlay(rightPage, 'right')}
      {renderEmptyRightPageOverlay()}
    </div>
  )
}
