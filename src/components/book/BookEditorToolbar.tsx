import React, { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Palette,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Wand2,
} from 'lucide-react'
import {
  FONT_OPTIONS,
  FONT_SIZES,
  HIGHLIGHT_COLORS,
  INK_COLORS,
  LINE_SPACINGS,
  PARAGRAPH_SPACING_MAP,
} from '../../constants/typography'
import type { Chapter, ParagraphSpacingPreset } from '../../types/library'

interface BookEditorToolbarProps {
  editor: Editor | null
  activeChapter: Chapter | null
  chapterWords: number
  chapterChars: number
  onApplyChapterTypography: (changes: {
    defaultFont?: string
    defaultFontSize?: number
    lineSpacing?: number
    paragraphSpacing?: ParagraphSpacingPreset
  }) => void
  onBulkFormatChapterFont: (fontFamily?: string, fontSize?: number) => void
}

export const BookEditorToolbar: React.FC<BookEditorToolbarProps> = ({
  editor,
  activeChapter,
  chapterWords,
  chapterChars,
  onApplyChapterTypography,
  onBulkFormatChapterFont,
}) => {
  const [, setSelectionTick] = useState(0)
  const [customSizeInput, setCustomSizeInput] = useState<string>('')
  const [showColorMenu, setShowColorMenu] = useState(false)
  const [showHighlightMenu, setShowHighlightMenu] = useState(false)
  const [showSpacingMenu, setShowSpacingMenu] = useState(false)

  useEffect(() => {
    if (!editor) return
    const refresh = () => setSelectionTick((n) => n + 1)
    editor.on('selectionUpdate', refresh)
    editor.on('transaction', refresh)
    return () => {
      editor.off('selectionUpdate', refresh)
      editor.off('transaction', refresh)
    }
  }, [editor])

  const textStyleAttrs = editor?.getAttributes('textStyle') ?? {}
  const activeFont =
    (textStyleAttrs.fontFamily as string | undefined) ||
    activeChapter?.defaultFont ||
    FONT_OPTIONS[2].value
  const rawFontSize = textStyleAttrs.fontSize as string | undefined
  const parsedFontSize = rawFontSize
    ? parseInt(rawFontSize, 10)
    : activeChapter?.defaultFontSize ?? 16

  const activeHeading = editor?.isActive('heading', { level: 1 })
    ? 'h1'
    : editor?.isActive('heading', { level: 2 })
    ? 'h2'
    : editor?.isActive('heading', { level: 3 })
    ? 'h3'
    : 'p'

  const handleFontChange = (fontVal: string) => {
    if (editor && !editor.state.selection.empty) {
      editor.chain().focus().setFontFamily(fontVal).run()
    } else if (editor) {
      editor.chain().focus().setFontFamily(fontVal).run()
      onApplyChapterTypography({ defaultFont: fontVal })
    } else {
      onApplyChapterTypography({ defaultFont: fontVal })
    }
  }

  const handleSizeChange = (px: number) => {
    const clamped = Math.max(8, Math.min(72, Math.round(px)))
    if (editor && !editor.state.selection.empty) {
      editor.chain().focus().setFontSize(`${clamped}px`).run()
    } else if (editor) {
      editor.chain().focus().setFontSize(`${clamped}px`).run()
      onApplyChapterTypography({ defaultFontSize: clamped })
    } else {
      onApplyChapterTypography({ defaultFontSize: clamped })
    }
  }

  const handleHeadingChange = (val: string) => {
    if (!editor) return
    if (val === 'p') editor.chain().focus().setParagraph().run()
    if (val === 'h1') editor.chain().focus().toggleHeading({ level: 1 }).run()
    if (val === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run()
    if (val === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run()
  }

  const btnBase =
    'flex h-7 w-7 items-center justify-center rounded border transition-colors text-[#e9d5ab] disabled:opacity-35 disabled:cursor-not-allowed'
  const btnInactive =
    'border-transparent hover:border-[#b8862d]/45 hover:bg-[#3a2210]/70 hover:text-[#ffe6b0]'
  const btnActive = 'border-[#dfb25b]/75 bg-[#6f151c]/85 text-[#ffe6b0] shadow-inner'

  return (
    <div className="relative z-40 mx-auto flex w-full max-w-[1260px] flex-wrap items-center justify-center gap-1 rounded-xl border border-[#b8862d]/35 bg-[#1b1008]/92 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md">
      {/* Undo / Redo */}
      <div className="flex items-center gap-0.5 border-r border-[#b8862d]/20 pr-1.5">
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          disabled={!editor?.can().undo()}
          onClick={() => editor?.chain().focus().undo().run()}
          className={`${btnBase} ${btnInactive}`}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Y)"
          disabled={!editor?.can().redo()}
          onClick={() => editor?.chain().focus().redo().run()}
          className={`${btnBase} ${btnInactive}`}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Heading Style */}
      <select
        aria-label="Text block style"
        value={activeHeading}
        onChange={(e) => handleHeadingChange(e.target.value)}
        className="h-7 rounded border border-[#b8862d]/30 bg-[#27170c] px-1.5 text-xs text-[#f2dfb8] focus:border-[#dfb25b] focus:outline-none"
      >
        <option value="p">Paragraph</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>

      {/* Font Family */}
      <select
        aria-label="Font family"
        value={
          FONT_OPTIONS.find((f) => f.value === activeFont || activeFont.includes(f.label))?.value ??
          FONT_OPTIONS[0].value
        }
        onChange={(e) => handleFontChange(e.target.value)}
        className="h-7 max-w-[146px] rounded border border-[#b8862d]/30 bg-[#27170c] px-1.5 text-xs text-[#f2dfb8] focus:border-[#dfb25b] focus:outline-none"
      >
        {FONT_OPTIONS.map((f) => (
          <option key={f.label} value={f.value} style={{ fontFamily: f.value }}>
            {f.label}
          </option>
        ))}
      </select>

      {/* Font Size Preset + Custom Input */}
      <div className="flex items-center gap-1 border-r border-[#b8862d]/20 pr-1.5">
        <select
          aria-label="Font size"
          value={FONT_SIZES.includes(parsedFontSize as (typeof FONT_SIZES)[number]) ? parsedFontSize : 'custom'}
          onChange={(e) => {
            if (e.target.value !== 'custom') {
              handleSizeChange(Number(e.target.value))
            }
          }}
          className="h-7 rounded border border-[#b8862d]/30 bg-[#27170c] px-1 text-xs text-[#f2dfb8] focus:border-[#dfb25b] focus:outline-none"
        >
          {FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz}px
            </option>
          ))}
          {!FONT_SIZES.includes(parsedFontSize as (typeof FONT_SIZES)[number]) && (
            <option value="custom">{parsedFontSize}px</option>
          )}
        </select>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            const num = parseInt(customSizeInput, 10)
            if (Number.isFinite(num) && num >= 8 && num <= 72) {
              handleSizeChange(num)
              setCustomSizeInput('')
            }
          }}
          className="flex items-center"
        >
          <input
            type="number"
            min={8}
            max={72}
            placeholder="px"
            title="Custom font size (8–72px), press Enter"
            value={customSizeInput}
            onChange={(e) => setCustomSizeInput(e.target.value)}
            className="h-7 w-11 rounded border border-[#b8862d]/30 bg-[#27170c] px-1 text-center text-xs text-[#f2dfb8] placeholder-[#9e8355]/70 focus:border-[#dfb25b] focus:outline-none"
          />
        </form>

        <button
          type="button"
          title="Apply current font & size across entire chapter"
          onClick={() => onBulkFormatChapterFont(activeFont, parsedFontSize)}
          className="flex h-7 items-center gap-1 rounded border border-[#b8862d]/30 bg-[#2d1a0d] px-1.5 text-[11px] text-[#e7c785] transition-colors hover:border-[#dfb25b]/70 hover:bg-[#422612]"
        >
          <Wand2 className="h-3 w-3" />
          <span className="hidden xl:inline">Chapter Font</span>
        </button>
      </div>

      {/* Inline Style Controls */}
      <div className="flex items-center gap-0.5 border-r border-[#b8862d]/20 pr-1.5">
        <button
          type="button"
          title="Bold (Ctrl+B)"
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className={`${btnBase} ${editor?.isActive('bold') ? btnActive : btnInactive}`}
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Italic (Ctrl+I)"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className={`${btnBase} ${editor?.isActive('italic') ? btnActive : btnInactive}`}
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Underline (Ctrl+U)"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className={`${btnBase} ${editor?.isActive('underline') ? btnActive : btnInactive}`}
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Strikethrough"
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          className={`${btnBase} ${editor?.isActive('strike') ? btnActive : btnInactive}`}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>

        {/* Ink Color Popover */}
        <div className="relative">
          <button
            type="button"
            title="Text Ink Color"
            onClick={() => {
              setShowColorMenu((v) => !v)
              setShowHighlightMenu(false)
              setShowSpacingMenu(false)
            }}
            className={`${btnBase} ${btnInactive}`}
          >
            <Palette className="h-3.5 w-3.5" />
          </button>
          {showColorMenu && (
            <div className="absolute top-9 left-0 z-50 w-44 rounded-lg border border-[#b8862d]/45 bg-[#1e1209] p-2 shadow-2xl">
              <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#cba358] uppercase">
                Ink Color
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {INK_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      editor?.chain().focus().setColor(c.value).run()
                      setShowColorMenu(false)
                    }}
                    className="h-6 w-full rounded border border-[#f5dfa9]/30 transition-transform hover:scale-105"
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#b8862d]/20 pt-1.5">
                <input
                  type="color"
                  aria-label="Custom text color"
                  onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()}
                  className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <button
                  type="button"
                  onClick={() => {
                    editor?.chain().focus().unsetColor().run()
                    setShowColorMenu(false)
                  }}
                  className="text-[11px] text-[#e7c785] hover:underline"
                >
                  Reset ink
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Highlight Popover */}
        <div className="relative">
          <button
            type="button"
            title="Highlight Color"
            onClick={() => {
              setShowHighlightMenu((v) => !v)
              setShowColorMenu(false)
              setShowSpacingMenu(false)
            }}
            className={`${btnBase} ${editor?.isActive('highlight') ? btnActive : btnInactive}`}
          >
            <Highlighter className="h-3.5 w-3.5" />
          </button>
          {showHighlightMenu && (
            <div className="absolute top-9 left-0 z-50 w-44 rounded-lg border border-[#b8862d]/45 bg-[#1e1209] p-2 shadow-2xl">
              <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#cba358] uppercase">
                Highlight Wash
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      editor?.chain().focus().toggleHighlight({ color: c.value }).run()
                      setShowHighlightMenu(false)
                    }}
                    className="h-6 w-7 rounded border border-[#f5dfa9]/30 transition-transform hover:scale-105"
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  editor?.chain().focus().unsetHighlight().run()
                  setShowHighlightMenu(false)
                }}
                className="mt-2 w-full rounded border border-[#b8862d]/25 py-1 text-[11px] text-[#e7c785] hover:bg-[#351f0f]"
              >
                Clear highlight
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          title="Clear Formatting"
          onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
          className={`${btnBase} ${btnInactive}`}
        >
          <Eraser className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Alignment */}
      <div className="flex items-center gap-0.5 border-r border-[#b8862d]/20 pr-1.5">
        <button
          type="button"
          title="Align Left"
          onClick={() => editor?.chain().focus().setTextAlign('left').run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: 'left' }) ? btnActive : btnInactive}`}
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Align Center"
          onClick={() => editor?.chain().focus().setTextAlign('center').run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: 'center' }) ? btnActive : btnInactive}`}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Align Right"
          onClick={() => editor?.chain().focus().setTextAlign('right').run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: 'right' }) ? btnActive : btnInactive}`}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Justify"
          onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: 'justify' }) ? btnActive : btnInactive}`}
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Lists & Indentation */}
      <div className="flex items-center gap-0.5 border-r border-[#b8862d]/20 pr-1.5">
        <button
          type="button"
          title="Bullet List"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          className={`${btnBase} ${editor?.isActive('bulletList') ? btnActive : btnInactive}`}
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Numbered List"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          className={`${btnBase} ${editor?.isActive('orderedList') ? btnActive : btnInactive}`}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Decrease Indent (Shift+Tab)"
          onClick={() => {
            if (!editor) return
            if (editor.isActive('listItem')) {
              editor.chain().focus().liftListItem('listItem').run()
            } else {
              editor.chain().focus().outdent().run()
            }
          }}
          className={`${btnBase} ${btnInactive}`}
        >
          <IndentDecrease className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Increase Indent (Tab)"
          onClick={() => {
            if (!editor) return
            if (editor.isActive('listItem')) {
              editor.chain().focus().sinkListItem('listItem').run()
            } else {
              editor.chain().focus().indent().run()
            }
          }}
          className={`${btnBase} ${btnInactive}`}
        >
          <IndentIncrease className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Line & Paragraph Spacing */}
      <div className="relative border-r border-[#b8862d]/20 pr-1.5">
        <button
          type="button"
          onClick={() => {
            setShowSpacingMenu((v) => !v)
            setShowColorMenu(false)
            setShowHighlightMenu(false)
          }}
          className="flex h-7 items-center gap-1 rounded border border-[#b8862d]/25 bg-[#27170c] px-2 text-[11px] text-[#e9d5ab] hover:border-[#dfb25b]/60"
        >
          Spacing
        </button>
        {showSpacingMenu && activeChapter && (
          <div className="absolute top-9 right-0 z-50 w-52 rounded-lg border border-[#b8862d]/45 bg-[#1e1209] p-3 shadow-2xl">
            <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#cba358] uppercase">
              Line Spacing
            </div>
            <div className="mb-3 grid grid-cols-2 gap-1">
              {LINE_SPACINGS.map((ls) => (
                <button
                  key={ls.value}
                  type="button"
                  onClick={() => onApplyChapterTypography({ lineSpacing: ls.value })}
                  className={`rounded border px-2 py-1 text-left text-[11px] ${
                    activeChapter.lineSpacing === ls.value
                      ? 'border-[#dfb25b] bg-[#6f151c]/80 text-[#ffe8b6]'
                      : 'border-[#b8862d]/20 text-[#e7d1a5] hover:bg-[#2f1b0d]'
                  }`}
                >
                  {ls.label}
                </button>
              ))}
            </div>
            <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#cba358] uppercase">
              Paragraph Spacing
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(PARAGRAPH_SPACING_MAP) as ParagraphSpacingPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onApplyChapterTypography({ paragraphSpacing: key })}
                  className={`rounded border px-2 py-1 text-left text-[11px] ${
                    activeChapter.paragraphSpacing === key
                      ? 'border-[#dfb25b] bg-[#6f151c]/80 text-[#ffe8b6]'
                      : 'border-[#b8862d]/20 text-[#e7d1a5] hover:bg-[#2f1b0d]'
                  }`}
                >
                  {PARAGRAPH_SPACING_MAP[key].label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Live Word & Character Counts */}
      <div className="flex items-center gap-2 pl-1 text-[11px] text-[#cbb07b]">
        <span>
          <strong className="text-[#f2ddb2]">{chapterWords.toLocaleString()}</strong> words
        </span>
        <span className="opacity-40">•</span>
        <span>
          <strong className="text-[#f2ddb2]">{chapterChars.toLocaleString()}</strong> chars
        </span>
      </div>
    </div>
  )
}

