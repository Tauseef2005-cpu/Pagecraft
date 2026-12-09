import { Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TextStyleKit } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import Placeholder from '@tiptap/extension-placeholder'
import CharacterCount from '@tiptap/extension-character-count'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType
      outdent: () => ReturnType
    }
  }
}

/**
 * Custom indentation extension for paragraphs and headings via `data-indent`
 * attribute (0..4) and Tab / Shift-Tab keyboard shortcuts.
 */
export const IndentExtension = Extension.create({
  name: 'indent',

  addOptions() {
    return {
      types: ['paragraph', 'heading'],
      minLevel: 0,
      maxLevel: 4,
    }
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const raw = element.getAttribute('data-indent')
              const parsed = raw ? parseInt(raw, 10) : 0
              return Number.isFinite(parsed) ? Math.max(0, Math.min(4, parsed)) : 0
            },
            renderHTML: (attributes) => {
              if (!attributes.indent || attributes.indent === 0) {
                return {}
              }
              return { 'data-indent': String(attributes.indent) }
            },
          },
        },
      },
    ]
  },

  addCommands() {
    return {
      indent:
        () =>
        ({ tr, state, dispatch }) => {
          const { selection } = state
          let modified = false
          tr.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
            if (this.options.types.includes(node.type.name)) {
              const current = Number(node.attrs.indent || 0)
              if (current < this.options.maxLevel) {
                tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: current + 1 })
                modified = true
              }
            }
          })
          if (modified && dispatch) {
            dispatch(tr)
          }
          return modified
        },
      outdent:
        () =>
        ({ tr, state, dispatch }) => {
          const { selection } = state
          let modified = false
          tr.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
            if (this.options.types.includes(node.type.name)) {
              const current = Number(node.attrs.indent || 0)
              if (current > this.options.minLevel) {
                tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: current - 1 })
                modified = true
              }
            }
          })
          if (modified && dispatch) {
            dispatch(tr)
          }
          return modified
        },
    }
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.isActive('listItem')) {
          return this.editor.commands.sinkListItem('listItem')
        }
        return this.editor.commands.indent()
      },
      'Shift-Tab': () => {
        if (this.editor.isActive('listItem')) {
          return this.editor.commands.liftListItem('listItem')
        }
        return this.editor.commands.outdent()
      },
    }
  },
})

/**
 * Cleans pasted HTML from external websites, PDFs, or Word documents:
 * preserves rich formatting (bold, italic, underline, lists, headings, font-family,
 * font-size, ink color, highlight) while stripping layout-breaking backgrounds,
 * fixed widths, position styles, and scripts so text fits cleanly on parchment.
 */
export function sanitizePastedHtml(html: string): string {
  if (!html) return html
  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')

    doc.querySelectorAll('script, style, meta, link, iframe, object').forEach((el) => el.remove())

    doc.body.querySelectorAll('*').forEach((el) => {
      const htmlEl = el as HTMLElement
      // Remove class attributes from arbitrary websites that might interfere
      htmlEl.removeAttribute('class')
      htmlEl.removeAttribute('width')
      htmlEl.removeAttribute('height')

      if (htmlEl.style) {
        const preservedFont = htmlEl.style.fontFamily
        const preservedSize = htmlEl.style.fontSize
        const preservedWeight = htmlEl.style.fontWeight
        const preservedStyle = htmlEl.style.fontStyle
        const preservedDeco = htmlEl.style.textDecoration
        const preservedAlign = htmlEl.style.textAlign
        const preservedColor = htmlEl.style.color

        // Only keep text-relevant inline styles; discard page-breaking layout styles
        htmlEl.removeAttribute('style')
        if (preservedFont) htmlEl.style.fontFamily = preservedFont
        if (preservedSize) {
          // Clamp pasted font sizes to sensible readable bounds (10px - 40px)
          const pxMatch = preservedSize.match(/([\d.]+)\s*(px|pt)?/i)
          if (pxMatch) {
            let val = parseFloat(pxMatch[1])
            if (pxMatch[2]?.toLowerCase() === 'pt') val = Math.round(val * 1.333)
            val = Math.max(10, Math.min(40, Math.round(val)))
            htmlEl.style.fontSize = `${val}px`
          }
        }
        if (preservedWeight === 'bold' || Number(preservedWeight) >= 600) {
          htmlEl.style.fontWeight = 'bold'
        }
        if (preservedStyle === 'italic') htmlEl.style.fontStyle = 'italic'
        if (preservedDeco) htmlEl.style.textDecoration = preservedDeco
        if (preservedAlign) htmlEl.style.textAlign = preservedAlign
        // Ignore pure white/transparent ink from dark-mode websites so text stays readable on parchment
        if (
          preservedColor &&
          !/rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)|#fff(fff)?$/i.test(preservedColor.trim())
        ) {
          htmlEl.style.color = preservedColor
        }
      }
    })

    return doc.body.innerHTML
  } catch {
    return html
  }
}

export function plainTextToHtmlParagraphs(text: string): string {
  if (!text) return '<p></p>'
  const trimmed = text.trim()
  if (!trimmed) return '<p></p>'

  const chunks = trimmed.split(/\r?\n\r?\n+/)
  if (chunks.length === 1 && trimmed.includes('\n')) {
    const lines = trimmed.split(/\r?\n+/).filter((l) => l.trim().length > 0)
    if (lines.length > 1) {
      return lines.map((line) => `<p>${escapeSnippetHtml(line.trim())}</p>`).join('')
    }
  }

  const result = chunks
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0)
    .map((chunk) => {
      const withBr = chunk
        .split(/\r?\n/)
        .map((l) => escapeSnippetHtml(l.trim()))
        .join('<br>')
      return `<p>${withBr}</p>`
    })
    .join('')

  return result || '<p></p>'
}

function escapeSnippetHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function createBookEditorExtensions(placeholderText = 'Click anywhere on this parchment page and begin writing...') {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
    }),
    TextStyleKit,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    IndentExtension,
    Placeholder.configure({
      placeholder: placeholderText,
    }),
    CharacterCount,
  ]
}

