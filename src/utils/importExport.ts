import { jsPDF } from 'jspdf'
import mammoth from 'mammoth'
import { marked } from 'marked'
import TurndownService from 'turndown'
import { sanitizePastedHtml } from '../extensions/TipTapExtensions'
import type { LibraryBackupPayload } from '../types/library'
import { htmlToPlainText } from './pagination'

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function safeSlug(name: string): string {
  return (name || 'document')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/(^-|-$)/g, '') || 'codex-export'
}

export function exportChapterAsTxt(bookTitle: string, chapterTitle: string, contentHtml: string) {
  const plain = htmlToPlainText(contentHtml)
  const output = `${bookTitle}\n${'='.repeat(Math.min(60, bookTitle.length))}\n\n${chapterTitle}\n${'-'.repeat(Math.min(60, chapterTitle.length))}\n\n${plain}\n`
  triggerDownload(
    new Blob([output], { type: 'text/plain;charset=utf-8' }),
    `${safeSlug(bookTitle)}-${safeSlug(chapterTitle)}.txt`
  )
}

export function exportChapterAsMarkdown(bookTitle: string, chapterTitle: string, contentHtml: string) {
  const turndown = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
  })
  const mdBody = turndown.turndown(contentHtml || '')
  const output = `# ${bookTitle}\n\n## ${chapterTitle}\n\n${mdBody}\n`
  triggerDownload(
    new Blob([output], { type: 'text/markdown;charset=utf-8' }),
    `${safeSlug(bookTitle)}-${safeSlug(chapterTitle)}.md`
  )
}

export function exportChapterAsPdf(
  bookTitle: string,
  chapterTitle: string,
  chapterDescription: string,
  contentHtml: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 56
  const maxWidth = pageWidth - marginX * 2
  let y = 64

  const paintPageBackground = (pageNum: number) => {
    doc.setFillColor(246, 236, 214)
    doc.rect(0, 0, pageWidth, pageHeight, 'F')
    doc.setDrawColor(186, 141, 63)
    doc.setLineWidth(1.2)
    doc.rect(28, 28, pageWidth - 56, pageHeight - 56)
    doc.setLineWidth(0.5)
    doc.rect(34, 34, pageWidth - 68, pageHeight - 68)
    doc.setFont('times', 'italic')
    doc.setFontSize(9.5)
    doc.setTextColor(115, 82, 42)
    doc.text(`${bookTitle}  —  ${chapterTitle}`, marginX, pageHeight - 40)
    doc.text(`Page ${pageNum}`, pageWidth - marginX, pageHeight - 40, { align: 'right' })
  }

  let pageNumber = 1
  paintPageBackground(pageNumber)

  // Header
  doc.setFont('times', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(125, 88, 34)
  doc.text(bookTitle.toUpperCase(), pageWidth / 2, y, { align: 'center' })
  y += 24

  doc.setFontSize(20)
  doc.setTextColor(43, 27, 14)
  const titleLines = doc.splitTextToSize(chapterTitle, maxWidth)
  doc.text(titleLines, pageWidth / 2, y, { align: 'center' })
  y += titleLines.length * 24

  if (chapterDescription) {
    doc.setFont('times', 'italic')
    doc.setFontSize(11.5)
    doc.setTextColor(92, 62, 30)
    const descLines = doc.splitTextToSize(chapterDescription, maxWidth - 40)
    doc.text(descLines, pageWidth / 2, y, { align: 'center' })
    y += descLines.length * 16 + 8
  }

  doc.setDrawColor(186, 141, 63)
  doc.line(marginX + 80, y, pageWidth - marginX - 80, y)
  y += 24

  // Body paragraphs parsed cleanly from DOM
  const temp = document.createElement('div')
  temp.innerHTML = contentHtml || ''
  const blocks = Array.from(temp.querySelectorAll('h1, h2, h3, p, li, blockquote'))
  const paragraphs =
    blocks.length > 0
      ? blocks.map((b) => ({
          tag: b.tagName.toUpperCase(),
          text: (b.textContent ?? '').replace(/\s+/g, ' ').trim(),
        }))
      : [{ tag: 'P', text: htmlToPlainText(contentHtml) }]

  for (const item of paragraphs) {
    if (!item.text) continue

    let fontSize = 12
    let style: 'normal' | 'bold' | 'italic' = 'normal'
    let prefix = ''
    let extraGap = 10

    if (item.tag === 'H1') {
      fontSize = 16
      style = 'bold'
      extraGap = 12
    } else if (item.tag === 'H2') {
      fontSize = 14
      style = 'bold'
      extraGap = 10
    } else if (item.tag === 'H3') {
      fontSize = 12.5
      style = 'bold'
      extraGap = 8
    } else if (item.tag === 'LI') {
      prefix = '•  '
      extraGap = 6
    } else if (item.tag === 'BLOCKQUOTE') {
      style = 'italic'
      prefix = '“'
    }

    doc.setFont('times', style)
    doc.setFontSize(fontSize)
    doc.setTextColor(43, 27, 14)

    const textStr = item.tag === 'BLOCKQUOTE' ? `${prefix}${item.text}”` : `${prefix}${item.text}`
    const wrapped = doc.splitTextToSize(textStr, maxWidth - (item.tag === 'LI' ? 16 : 0))
    const lineH = fontSize * 1.48

    for (const line of wrapped) {
      if (y + lineH > pageHeight - 68) {
        doc.addPage()
        pageNumber++
        paintPageBackground(pageNumber)
        y = 64
        doc.setFont('times', style)
        doc.setFontSize(fontSize)
        doc.setTextColor(43, 27, 14)
      }
      doc.text(line, marginX + (item.tag === 'LI' ? 12 : 0), y)
      y += lineH
    }
    y += extraGap
  }

  doc.save(`${safeSlug(bookTitle)}-${safeSlug(chapterTitle)}.pdf`)
}

export function downloadBackupJson(payload: LibraryBackupPayload) {
  const json = JSON.stringify(payload, null, 2)
  const dateTag = new Date().toISOString().slice(0, 10)
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
    `codex-antiqua-backup-${dateTag}.json`
  )
}

export async function parseImportedDocumentFile(file: File): Promise<{
  title: string
  html: string
}> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Imported Volume'

  if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer()
    const result = await mammoth.convertToHtml({ arrayBuffer })
    return {
      title: baseTitle,
      html: sanitizePastedHtml(result.value) || '<p></p>',
    }
  }

  const rawText = await file.text()

  if (ext === 'md' || ext === 'markdown') {
    const rendered = await marked.parse(rawText)
    return {
      title: baseTitle,
      html: sanitizePastedHtml(rendered) || '<p></p>',
    }
  }

  // Plain TXT -> clean paragraphs
  const escaped = rawText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  const paragraphs = escaped
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/\r?\n/g, '<br>')}</p>`)

  return {
    title: baseTitle,
    html: paragraphs.length > 0 ? paragraphs.join('') : '<p></p>',
  }
}

