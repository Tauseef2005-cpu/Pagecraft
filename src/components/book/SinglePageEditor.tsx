import React, { useEffect, useRef } from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import { PARAGRAPH_SPACING_MAP } from '../../constants/typography'
import { createBookEditorExtensions, sanitizePastedHtml } from '../../extensions/TipTapExtensions'
import type { ParagraphSpacingPreset, ReadingTheme } from '../../types/library'

interface SinglePageEditorProps {
  pageKey: string
  html: string
  contentWidth: number
  contentHeight: number
  defaultFont: string
  defaultFontSize: number
  lineSpacing: number
  paragraphSpacing: ParagraphSpacingPreset
  theme: ReadingTheme
  placeholder?: string
  autoFocusEnd?: boolean
  pendingCaretOffset?: number | null
  onConsumedPendingCaret?: () => void
  onFocusEditor: (editor: Editor, pageKey: string) => void
  onContentChange: (pageKey: string, nextHtml: string, isOverflowing: boolean, caretOffsetInPage: number) => void
  onOverflowTrigger?: (pageKey: string, nextHtml: string, caretOffsetInPage: number) => void
  onPasteTrigger?: (
    pageKey: string,
    pasted: { html?: string; text?: string },
    currentHtml: string,
    caretOffsetInPage: number
  ) => void
}

function getCaretTextOffset(root: HTMLElement): number {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return 0
  const range = sel.getRangeAt(0)
  if (!root.contains(range.startContainer)) return 0
  const preRange = range.cloneRange()
  preRange.selectNodeContents(root)
  preRange.setEnd(range.startContainer, range.startOffset)
  return preRange.toString().length
}

function setCaretTextOffset(root: HTMLElement, targetOffset: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let remaining = Math.max(0, targetOffset)
  let node = walker.nextNode()
  let lastTextNode: Text | null = null

  while (node) {
    const textNode = node as Text
    lastTextNode = textNode
    const len = textNode.nodeValue?.length ?? 0
    if (remaining <= len) {
      const sel = window.getSelection()
      if (sel) {
        const range = document.createRange()
        range.setStart(textNode, remaining)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }
      return
    }
    remaining -= len
    node = walker.nextNode()
  }

  // Fallback: place at end
  if (lastTextNode) {
    const sel = window.getSelection()
    if (sel) {
      const range = document.createRange()
      range.setStart(lastTextNode, lastTextNode.nodeValue?.length ?? 0)
      range.collapse(true)
      sel.removeAllRanges()
      sel.addRange(range)
    }
  }
}

export const SinglePageEditor: React.FC<SinglePageEditorProps> = ({
  pageKey,
  html,
  contentWidth,
  contentHeight,
  defaultFont,
  defaultFontSize,
  lineSpacing,
  paragraphSpacing,
  theme,
  placeholder,
  autoFocusEnd,
  pendingCaretOffset,
  onConsumedPendingCaret,
  onFocusEditor,
  onContentChange,
  onOverflowTrigger,
  onPasteTrigger,
}) => {
  const lastHtmlRef = useRef<string>(html)
  const overflowFiredRef = useRef<boolean>(false)
  const onFocusRef = useRef(onFocusEditor)
  const onChangeRef = useRef(onContentChange)
  const onOverflowRef = useRef(onOverflowTrigger)
  const onPasteRef = useRef(onPasteTrigger)
  const contentHeightRef = useRef(contentHeight)
  const pageKeyRef = useRef(pageKey)

  onFocusRef.current = onFocusEditor
  onChangeRef.current = onContentChange
  onOverflowRef.current = onOverflowTrigger
  onPasteRef.current = onPasteTrigger
  contentHeightRef.current = contentHeight
  pageKeyRef.current = pageKey

  const editor = useEditor({
    extensions: createBookEditorExtensions(placeholder),
    content: html || '<p></p>',
    editorProps: {
      attributes: {
        class: 'parchment-prose min-h-full w-full focus:outline-none',
        spellcheck: 'true',
      },
      transformPastedHTML(pastedHtml) {
        return sanitizePastedHtml(pastedHtml)
      },
      handlePaste(view, event) {
        const clipboard = event.clipboardData
        if (!clipboard) return false

        const pastedHtml = clipboard.getData('text/html')
        const pastedText = clipboard.getData('text/plain')

        if (!pastedHtml && !pastedText) return false

        if (onPasteRef.current) {
          event.preventDefault()
          const dom = view.dom as HTMLElement
          const caretOffset = getCaretTextOffset(dom)

          // If a text range was selected, delete selected text first
          const { state, dispatch } = view
          const { from, to } = state.selection
          let currentHtml = lastHtmlRef.current || ''
          if (from !== to) {
            dispatch(state.tr.deleteSelection())
            currentHtml = view.dom.innerHTML
          }

          onPasteRef.current(
            pageKeyRef.current,
            { html: pastedHtml, text: pastedText },
            currentHtml,
            caretOffset
          )
          return true
        }

        return false
      },
    },
    onFocus({ editor: ed }) {
      onFocusRef.current(ed, pageKeyRef.current)
    },
    onSelectionUpdate({ editor: ed }) {
      if (ed.isFocused) {
        onFocusRef.current(ed, pageKeyRef.current)
      }
    },
    onUpdate({ editor: ed }) {
      const nextHtml = ed.getHTML()
      lastHtmlRef.current = nextHtml
      const dom = ed.view.dom as HTMLElement
      const caretOffset = getCaretTextOffset(dom)
      const isOverflow = dom.scrollHeight > contentHeightRef.current + 3

      onChangeRef.current(pageKeyRef.current, nextHtml, isOverflow, caretOffset)

      if (isOverflow && !overflowFiredRef.current) {
        overflowFiredRef.current = true
        requestAnimationFrame(() => {
          onOverflowRef.current?.(pageKeyRef.current, nextHtml, caretOffset)
          setTimeout(() => {
            overflowFiredRef.current = false
          }, 80)
        })
      }
    },
  })

  // Sync external paginated HTML updates without wiping user typing unnecessarily
  useEffect(() => {
    if (!editor) return
    const normalizedIncoming = html || '<p></p>'
    if (normalizedIncoming !== lastHtmlRef.current && editor.getHTML() !== normalizedIncoming) {
      lastHtmlRef.current = normalizedIncoming
      editor.commands.setContent(normalizedIncoming, { emitUpdate: false })
    }
  }, [editor, html, pageKey])

  // Restore caret if pagination moved the cursor onto this page
  useEffect(() => {
    if (!editor) return
    if (pendingCaretOffset !== null && pendingCaretOffset !== undefined) {
      requestAnimationFrame(() => {
        editor.commands.focus()
        setCaretTextOffset(editor.view.dom as HTMLElement, pendingCaretOffset)
        onFocusRef.current(editor, pageKeyRef.current)
        onConsumedPendingCaret?.()
      })
    } else if (autoFocusEnd) {
      requestAnimationFrame(() => {
        editor.commands.focus('end')
        onFocusRef.current(editor, pageKeyRef.current)
      })
    }
  }, [editor, pendingCaretOffset, autoFocusEnd, onConsumedPendingCaret])

  const inkColor = theme === 'night' ? '#ead5ad' : '#2b1b0e'

  return (
    <div
      className="relative overflow-hidden cursor-text"
      style={
        {
          width: `${contentWidth}px`,
          height: `${contentHeight}px`,
          '--book-font': defaultFont,
          '--book-font-size': `${defaultFontSize}px`,
          '--book-line-height': String(lineSpacing),
          '--book-p-gap': PARAGRAPH_SPACING_MAP[paragraphSpacing]?.em ?? '0.75em',
          '--book-ink': inkColor,
        } as React.CSSProperties
      }
      onMouseDown={(e) => {
        // Ensure clicking lower empty area of a page focuses the editor cleanly
        e.stopPropagation()
        if (editor && !editor.isFocused) {
          editor.commands.focus('end')
        }
      }}
      onPaste={(e) => {
        // Fallback for container-level paste
        if (editor && !editor.isFocused) {
          const clipboard = e.clipboardData
          if (!clipboard) return
          const pastedHtml = clipboard.getData('text/html')
          const pastedText = clipboard.getData('text/plain')
          if (!pastedHtml && !pastedText) return
          e.preventDefault()
          e.stopPropagation()
          const currentHtml = lastHtmlRef.current || editor.getHTML()
          const dom = editor.view.dom as HTMLElement
          const caretOffset = getCaretTextOffset(dom)
          onPasteRef.current?.(
            pageKeyRef.current,
            { html: pastedHtml, text: pastedText },
            currentHtml,
            caretOffset
          )
        }
      }}
    >
      <EditorContent editor={editor} className="h-full w-full cursor-text" />
    </div>
  )
}

