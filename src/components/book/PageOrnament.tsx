import React from 'react'
import type { ReadingTheme } from '../../types/library'

interface CornerFiligreeProps {
  position: 'top-left' | 'bottom-left' | 'top-right' | 'bottom-right'
  theme: ReadingTheme
}

const CornerFiligree: React.FC<CornerFiligreeProps> = ({ position, theme }) => {
  const strokeColor = theme === 'night' ? '#c69d4c' : '#9c6e22'
  const highlightColor = theme === 'night' ? '#e5c176' : '#c9973b'

  let transform = ''
  let posClass = ''
  if (position === 'top-left') {
    posClass = 'top-[10px] left-[10px]'
    transform = ''
  } else if (position === 'bottom-left') {
    posClass = 'bottom-[10px] left-[10px]'
    transform = 'scale(1, -1)'
  } else if (position === 'top-right') {
    posClass = 'top-[10px] right-[10px]'
    transform = 'scale(-1, 1)'
  } else {
    posClass = 'bottom-[10px] right-[10px]'
    transform = 'scale(-1, -1)'
  }

  return (
    <svg
      viewBox="0 0 86 86"
      className={`pointer-events-none absolute ${posClass} h-[54px] w-[54px] select-none`}
      style={{ transform }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`goldGrad-${position}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={highlightColor} />
          <stop offset="55%" stopColor={strokeColor} />
          <stop offset="100%" stopColor="#6e4a12" />
        </linearGradient>
      </defs>
      <g
        fill="none"
        stroke={`url(#goldGrad-${position})`}
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Outer corner bracket */}
        <path d="M4 76 L4 12 Q4 4 12 4 L76 4" strokeWidth="1.6" />
        <path d="M9 66 L9 14 Q9 9 14 9 L66 9" strokeWidth="0.9" opacity="0.82" />
        {/* Corner rosette */}
        <circle cx="15" cy="15" r="4.2" fill={highlightColor} fillOpacity="0.22" />
        <circle cx="15" cy="15" r="1.7" fill={strokeColor} />
        {/* Flourish petals & scrollwork along top */}
        <path d="M21 15 C27 9, 34 10, 36 16 C37 21, 31 24, 28 20 C26 17, 29 14, 32 15" />
        <path d="M36 13 C43 7, 53 8, 57 14 C59 18, 54 21, 51 18" />
        <path d="M58 11 C64 8, 70 9, 75 6" strokeWidth="1.1" />
        {/* Flourish petals & scrollwork along left */}
        <path d="M15 21 C9 27, 10 34, 16 36 C21 37, 24 31, 20 28 C17 26, 14 29, 15 32" />
        <path d="M13 36 C7 43, 8 53, 14 57 C18 59, 21 54, 18 51" />
        <path d="M11 58 C8 64, 9 70, 6 75" strokeWidth="1.1" />
        {/* Diagonal inner filigree leaf */}
        <path d="M18 18 C24 22, 29 27, 32 32 C26 30, 21 25, 18 18 Z" fill={highlightColor} fillOpacity="0.18" />
        <path d="M23 24 C29 23, 35 26, 36 31" strokeWidth="1" opacity="0.75" />
        <path d="M24 23 C23 29, 26 35, 31 36" strokeWidth="1" opacity="0.75" />
      </g>
    </svg>
  )
}

interface PageOrnamentProps {
  side: 'left' | 'right'
  theme: ReadingTheme
  pageNumber: number
  headerTitle?: string
  isBookmarked?: boolean
  onToggleBookmark?: () => void
  children?: React.ReactNode
}

export const PageOrnament: React.FC<PageOrnamentProps> = ({
  side,
  theme,
  pageNumber,
  headerTitle,
  isBookmarked,
  onToggleBookmark,
  children,
}) => {
  const isLeft = side === 'left'
  const borderMain = theme === 'night' ? 'rgba(201, 159, 76, 0.55)' : 'rgba(148, 103, 30, 0.65)'
  const borderSub = theme === 'night' ? 'rgba(201, 159, 76, 0.28)' : 'rgba(148, 103, 30, 0.34)'

  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none ${
        theme === 'night' ? 'theme-night' : ''
      }`}
      style={{
        backgroundImage:
          theme === 'night'
            ? `linear-gradient(135deg, rgba(28, 21, 16, 0.94), rgba(20, 15, 11, 0.97)), url(/assets/${
                isLeft ? 'parchment-left.jpg' : 'parchment-right.jpg'
              })`
            : `url(/assets/${isLeft ? 'parchment-left.jpg' : 'parchment-right.jpg'})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundBlendMode: theme === 'night' ? 'multiply' : 'normal',
      }}
    >
      {/* Subtle warm aging & paper vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            theme === 'night'
              ? isLeft
                ? 'linear-gradient(to right, rgba(0,0,0,0.32) 0%, transparent 12%, transparent 80%, rgba(0,0,0,0.62) 100%)'
                : 'linear-gradient(to left, rgba(0,0,0,0.32) 0%, transparent 12%, transparent 80%, rgba(0,0,0,0.62) 100%)'
              : isLeft
              ? 'linear-gradient(to right, rgba(84,52,18,0.16) 0%, transparent 9%, transparent 82%, rgba(56,31,10,0.36) 96%, rgba(36,18,5,0.52) 100%)'
              : 'linear-gradient(to left, rgba(84,52,18,0.16) 0%, transparent 9%, transparent 82%, rgba(56,31,10,0.36) 96%, rgba(36,18,5,0.52) 100%)',
        }}
      />

      {/* Double-line antique golden border frame */}
      <div
        className="pointer-events-none absolute inset-[13px] rounded-[2px]"
        style={{ border: `1.25px solid ${borderMain}` }}
      />
      <div
        className="pointer-events-none absolute inset-[18px] rounded-[1px]"
        style={{ border: `0.75px solid ${borderSub}` }}
      />

      {/* Outer Corner Filigree Flourishes matching reference image */}
      {isLeft ? (
        <>
          <CornerFiligree position="top-left" theme={theme} />
          <CornerFiligree position="bottom-left" theme={theme} />
        </>
      ) : (
        <>
          <CornerFiligree position="top-right" theme={theme} />
          <CornerFiligree position="bottom-right" theme={theme} />
        </>
      )}

      {/* Subtle Burgundy Bookmark Ribbon Tab on bookmarked pages */}
      {isBookmarked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggleBookmark?.()
          }}
          title="Bookmarked page (click to remove)"
          className={`absolute top-0 z-20 flex h-8 w-5 items-end justify-center pb-1 shadow-md transition-transform hover:translate-y-0.5 ${
            isLeft ? 'left-12' : 'right-12'
          }`}
          style={{
            background: 'linear-gradient(180deg, #8b1922 0%, #650e15 100%)',
            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
            borderLeft: '1px solid rgba(226, 179, 89, 0.5)',
            borderRight: '1px solid rgba(226, 179, 89, 0.5)',
          }}
        />
      )}

      {/* Subtle running header */}
      {headerTitle && (
        <div
          className="pointer-events-none absolute top-[21px] right-12 left-12 truncate text-center text-[9.5px] tracking-[0.22em] uppercase opacity-60"
          style={{
            fontFamily: "'Cinzel', Georgia, serif",
            color: theme === 'night' ? '#d8ba7c' : '#6e491c',
          }}
        >
          {headerTitle}
        </div>
      )}

      {/* Page Body Container */}
      <div className="relative z-10 h-full w-full">{children}</div>

      {/* Page Number Footer */}
      <div
        className="pointer-events-none absolute right-12 bottom-[19px] left-12 text-center text-[11px] tracking-[0.18em] opacity-75"
        style={{
          fontFamily: "'Cinzel', Georgia, serif",
          color: theme === 'night' ? '#d8ba7c' : '#5e3c16',
        }}
      >
        — {pageNumber} —
      </div>
    </div>
  )
}

/**
 * Generates pure HTML markup matching PageOrnament visually for PageFlip's DOM sheets.
 */
export function buildFlipPageHtmlMarkup(params: {
  side: 'left' | 'right'
  theme: ReadingTheme
  pageNumber: number
  headerTitle?: string
  isBookmarked?: boolean
  isChapterCover?: boolean
  chapterRomanNumeral?: string
  chapterTitle?: string
  chapterDescription?: string
  bodyHtml: string
  defaultFont: string
  defaultFontSize: number
  lineSpacing: number
  paragraphGapEm: string
  paddingTop: number
  paddingBottom: number
  paddingLeft: number
  paddingRight: number
}): string {
  const {
    side,
    theme,
    pageNumber,
    headerTitle,
    isBookmarked,
    isChapterCover,
    chapterRomanNumeral,
    chapterTitle,
    chapterDescription,
    bodyHtml,
    defaultFont,
    defaultFontSize,
    lineSpacing,
    paragraphGapEm,
    paddingTop,
    paddingBottom,
    paddingLeft,
    paddingRight,
  } = params

  const isLeft = side === 'left'
  const isNight = theme === 'night'
  const strokeColor = isNight ? '#c69d4c' : '#9c6e22'
  const highlightColor = isNight ? '#e5c176' : '#c9973b'
  const borderMain = isNight ? 'rgba(201, 159, 76, 0.55)' : 'rgba(148, 103, 30, 0.65)'
  const borderSub = isNight ? 'rgba(201, 159, 76, 0.28)' : 'rgba(148, 103, 30, 0.34)'
  const inkColor = isNight ? '#ead5ad' : '#2b1b0e'
  const chromeColor = isNight ? '#d8ba7c' : '#634117'

  const bgImage = isNight
    ? `linear-gradient(135deg, rgba(28, 21, 16, 0.94), rgba(20, 15, 11, 0.97)), url(/assets/${
        isLeft ? 'parchment-left.jpg' : 'parchment-right.jpg'
      })`
    : `url(/assets/${isLeft ? 'parchment-left.jpg' : 'parchment-right.jpg'})`

  const vignette = isNight
    ? isLeft
      ? 'linear-gradient(to right, rgba(0,0,0,0.32) 0%, transparent 12%, transparent 80%, rgba(0,0,0,0.62) 100%)'
      : 'linear-gradient(to left, rgba(0,0,0,0.32) 0%, transparent 12%, transparent 80%, rgba(0,0,0,0.62) 100%)'
    : isLeft
    ? 'linear-gradient(to right, rgba(84,52,18,0.16) 0%, transparent 9%, transparent 82%, rgba(56,31,10,0.36) 96%, rgba(36,18,5,0.52) 100%)'
    : 'linear-gradient(to left, rgba(84,52,18,0.16) 0%, transparent 9%, transparent 82%, rgba(56,31,10,0.36) 96%, rgba(36,18,5,0.52) 100%)'

  const cornerSvg = (posStyle: string, transform: string) => `
    <svg viewBox="0 0 86 86" style="position:absolute;${posStyle}width:54px;height:54px;pointer-events:none;transform:${transform};">
      <g fill="none" stroke="${strokeColor}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 76 L4 12 Q4 4 12 4 L76 4" stroke-width="1.6" />
        <path d="M9 66 L9 14 Q9 9 14 9 L66 9" stroke-width="0.9" opacity="0.82" />
        <circle cx="15" cy="15" r="4.2" fill="${highlightColor}" fill-opacity="0.22" />
        <circle cx="15" cy="15" r="1.7" fill="${strokeColor}" />
        <path d="M21 15 C27 9, 34 10, 36 16 C37 21, 31 24, 28 20 C26 17, 29 14, 32 15" />
        <path d="M36 13 C43 7, 53 8, 57 14 C59 18, 54 21, 51 18" />
        <path d="M58 11 C64 8, 70 9, 75 6" stroke-width="1.1" />
        <path d="M15 21 C9 27, 10 34, 16 36 C21 37, 24 31, 20 28 C17 26, 14 29, 15 32" />
        <path d="M13 36 C7 43, 8 53, 14 57 C18 59, 21 54, 18 51" />
        <path d="M11 58 C8 64, 9 70, 6 75" stroke-width="1.1" />
        <path d="M18 18 C24 22, 29 27, 32 32 C26 30, 21 25, 18 18 Z" fill="${highlightColor}" fill-opacity="0.18" />
      </g>
    </svg>
  `

  const cornersHtml = isLeft
    ? cornerSvg('top:10px;left:10px;', '') + cornerSvg('bottom:10px;left:10px;', 'scale(1,-1)')
    : cornerSvg('top:10px;right:10px;', 'scale(-1,1)') + cornerSvg('bottom:10px;right:10px;', 'scale(-1,-1)')

  const bookmarkHtml = isBookmarked
    ? `<div style="position:absolute;top:0;${isLeft ? 'left:48px;' : 'right:48px;'}width:20px;height:32px;background:linear-gradient(180deg,#8b1922 0%,#650e15 100%);clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%);border-left:1px solid rgba(226,179,89,0.5);border-right:1px solid rgba(226,179,89,0.5);box-shadow:0 2px 6px rgba(0,0,0,0.45);z-index:5;"></div>`
    : ''

  const innerContent = isChapterCover
    ? `<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:16px 12px;color:${inkColor};">
        <div style="font-family:'Cinzel',Georgia,serif;font-size:11px;letter-spacing:0.3em;text-transform:uppercase;color:${strokeColor};margin-bottom:14px;">Chapter ${chapterRomanNumeral || ''}</div>
        <div style="width:78px;height:1px;background:linear-gradient(90deg,transparent,${highlightColor},transparent);margin-bottom:18px;"></div>
        <h1 style="font-family:'Cinzel','EB Garamond',Georgia,serif;font-size:24px;font-weight:700;line-height:1.25;margin:0 0 14px 0;color:${inkColor};">${escapeHtml(chapterTitle || '')}</h1>
        ${
          chapterDescription
            ? `<p style="font-family:'EB Garamond',Georgia,serif;font-style:italic;font-size:15px;line-height:1.55;max-width:84%;opacity:0.86;margin:0;">${escapeHtml(
                chapterDescription
              )}</p>`
            : ''
        }
        <div style="width:110px;height:1px;background:linear-gradient(90deg,transparent,${highlightColor},transparent);margin-top:22px;"></div>
      </div>`
    : `<div class="parchment-prose" style="--book-font:${defaultFont.replace(/"/g, "'")};--book-font-size:${defaultFontSize}px;--book-line-height:${lineSpacing};--book-p-gap:${paragraphGapEm};--book-ink:${inkColor};height:100%;overflow:hidden;">${bodyHtml}</div>`

  const solidBg = isNight ? '#1c1510' : '#eedbb7'

  return `
    <div style="position:relative;width:100%;height:100%;overflow:hidden;background-color:${solidBg};background-image:${bgImage};background-size:cover;background-position:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;${
    isNight ? 'background-blend-mode:multiply;' : ''
  }">
      <div style="position:absolute;inset:0;pointer-events:none;background:${vignette};"></div>
      <div style="position:absolute;inset:13px;border:1.25px solid ${borderMain};border-radius:2px;pointer-events:none;"></div>
      <div style="position:absolute;inset:18px;border:0.75px solid ${borderSub};border-radius:1px;pointer-events:none;"></div>
      ${cornersHtml}
      ${bookmarkHtml}
      ${
        headerTitle && !isChapterCover
          ? `<div style="position:absolute;top:21px;left:48px;right:48px;text-align:center;font-family:'Cinzel',Georgia,serif;font-size:9.5px;letter-spacing:0.22em;text-transform:uppercase;color:${chromeColor};opacity:0.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;">${escapeHtml(
              headerTitle
            )}</div>`
          : ''
      }
      <div style="position:relative;z-index:2;width:100%;height:100%;padding:${paddingTop}px ${paddingRight}px ${paddingBottom}px ${paddingLeft}px;box-sizing:border-box;">
        ${innerContent}
      </div>
      <div style="position:absolute;bottom:18px;left:48px;right:48px;text-align:center;font-family:'Cinzel',Georgia,serif;font-size:11px;letter-spacing:0.18em;color:${chromeColor};opacity:0.78;pointer-events:none;">— ${pageNumber} —</div>
    </div>
  `
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

