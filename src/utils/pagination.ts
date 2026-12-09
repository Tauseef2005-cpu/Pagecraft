import { PARAGRAPH_SPACING_MAP } from '../constants/typography'
import type { ParagraphSpacingPreset } from '../types/library'

export interface PaginationConfig {
  contentWidth: number
  contentHeight: number
  defaultFont: string
  defaultFontSize: number
  lineSpacing: number
  paragraphSpacing: ParagraphSpacingPreset
}

export interface TextCounts {
  words: number
  characters: number
}

let sharedMeasureHost: HTMLDivElement | null = null

function getMeasureHost(config: PaginationConfig): HTMLDivElement {
  if (!sharedMeasureHost) {
    sharedMeasureHost = document.createElement('div')
    sharedMeasureHost.setAttribute('aria-hidden', 'true')
    document.body.appendChild(sharedMeasureHost)
  }

  sharedMeasureHost.className = 'parchment-prose'
  sharedMeasureHost.style.position = 'fixed'
  sharedMeasureHost.style.left = '-99999px'
  sharedMeasureHost.style.top = '0'
  sharedMeasureHost.style.visibility = 'hidden'
  sharedMeasureHost.style.pointerEvents = 'none'
  sharedMeasureHost.style.width = `${Math.max(120, Math.floor(config.contentWidth))}px`
  sharedMeasureHost.style.margin = '0'
  sharedMeasureHost.style.padding = '0'
  sharedMeasureHost.style.boxSizing = 'border-box'
  sharedMeasureHost.style.setProperty('--book-font', config.defaultFont)
  sharedMeasureHost.style.setProperty('--book-font-size', `${config.defaultFontSize}px`)
  sharedMeasureHost.style.setProperty('--book-line-height', String(config.lineSpacing))
  sharedMeasureHost.style.setProperty(
    '--book-p-gap',
    PARAGRAPH_SPACING_MAP[config.paragraphSpacing]?.em ?? '0.75em'
  )

  return sharedMeasureHost
}

interface TextSegment {
  node: Text
  text: string
  tokens: string[] // alternating whitespace & word tokens or word chunks
}

function collectTextTokens(root: Node): { tokensPerNode: TextSegment[]; totalTokens: number } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const segments: TextSegment[] = []
  let total = 0
  let current = walker.nextNode()
  while (current) {
    const textNode = current as Text
    const text = textNode.nodeValue ?? ''
    if (text.length > 0) {
      // Split keeping whitespace attached to preceding/following tokens cleanly
      const tokens = text.match(/\S+\s*|\s+/g) ?? []
      if (tokens.length > 0) {
        segments.push({ node: textNode, text, tokens })
        total += tokens.length
      }
    }
    current = walker.nextNode()
  }
  return { tokensPerNode: segments, totalTokens: total }
}

/**
 * Clones an element keeping only tokens in range [startToken, endToken)
 * while preserving all nested formatting elements (strong, em, span, mark, etc.).
 */
function sliceElementByTokenRange(sourceEl: Element, startToken: number, endToken: number): HTMLElement {
  const clone = sourceEl.cloneNode(true) as HTMLElement
  const { tokensPerNode } = collectTextTokens(clone)

  let cursor = 0
  for (const seg of tokensPerNode) {
    const segLen = seg.tokens.length
    const segStart = cursor
    const segEnd = cursor + segLen
    cursor = segEnd

    const overlapStart = Math.max(0, startToken - segStart)
    const overlapEnd = Math.min(segLen, endToken - segStart)

    if (overlapStart >= overlapEnd) {
      seg.node.nodeValue = ''
    } else {
      let sliced = seg.tokens.slice(overlapStart, overlapEnd).join('')
      if (startToken > 0 && segStart <= startToken && overlapStart > 0) {
        sliced = sliced.replace(/^\s+/, '')
      }
      seg.node.nodeValue = sliced
    }
  }

  // Prune completely empty inline formatting wrappers without removing <br>
  const pruneEmpty = (node: Element) => {
    const children = Array.from(node.children)
    for (const child of children) {
      pruneEmpty(child)
      if (
        child.tagName !== 'BR' &&
        child.tagName !== 'HR' &&
        child.tagName !== 'IMG' &&
        (child.textContent ?? '') === '' &&
        !child.querySelector('br, hr, img')
      ) {
        child.remove()
      }
    }
  }
  pruneEmpty(clone)

  return clone
}

function normalizeTopLevelBlocks(html: string): HTMLElement[] {
  const parser = new DOMParser()
  const doc = parser.parseFromString(`<div>${html || '<p></p>'}</div>`, 'text/html')
  const root = doc.body.firstElementChild
  if (!root) return []

  const blocks: HTMLElement[] = []

  const extractBlocks = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').trim()
      if (text.length > 0) {
        const p = doc.createElement('p')
        p.textContent = text
        blocks.push(p)
      }
      return
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as HTMLElement
    const tag = el.tagName.toUpperCase()

    // Generic container wrappers (div, section, article, main, or Google Docs id wrappers)
    // that hold child paragraphs or headings should be recursively unpacked
    const isContainer =
      tag === 'DIV' ||
      tag === 'SECTION' ||
      tag === 'ARTICLE' ||
      tag === 'MAIN' ||
      (tag === 'B' && el.id.startsWith('docs-internal-guid'))

    if (isContainer && el.children.length > 0) {
      el.childNodes.forEach((child) => extractBlocks(child))
      return
    }

    // Check if a paragraph or div has multiple <br><br> dividing it into separate paragraphs
    if (tag === 'P' || tag === 'DIV') {
      const innerHtml = el.innerHTML
      if (/<br\s*\/?>\s*<br\s*\/?>/i.test(innerHtml)) {
        const parts = innerHtml.split(/<br\s*\/?>\s*<br\s*\/?>/i)
        for (const part of parts) {
          const trimmed = part.trim()
          if (trimmed.length > 0) {
            const p = doc.createElement('p')
            p.innerHTML = trimmed
            blocks.push(p)
          }
        }
        return
      }
    }

    blocks.push(el)
  }

  root.childNodes.forEach((child) => extractBlocks(child))
  return blocks
}

function isEffectivelyEmptyBlock(el: HTMLElement): boolean {
  const text = (el.textContent ?? '').replace(/\u00A0/g, ' ').trim()
  if (text.length > 0) return false
  if (el.querySelector('img, hr')) return false
  return true
}

/**
 * Splits rich HTML content into discrete page HTML strings that strictly fit
 * inside the target page content bounding box without overflowing.
 */
export function paginateHtmlToPages(html: string, config: PaginationConfig): string[] {
  const rawBlocks = normalizeTopLevelBlocks(html)
  if (rawBlocks.length === 0) return ['<p></p>']

  // Check if entire doc is just an empty placeholder paragraph
  if (rawBlocks.length === 1 && isEffectivelyEmptyBlock(rawBlocks[0])) {
    return ['<p></p>']
  }

  const maxH = Math.max(80, Math.floor(config.contentHeight))
  const host = getMeasureHost(config)
  host.innerHTML = ''

  const pages: string[] = []
  const queue: HTMLElement[] = rawBlocks.map((b) => b.cloneNode(true) as HTMLElement)

  const flushCurrentPage = () => {
    const content = host.innerHTML.trim()
    pages.push(content.length > 0 ? content : '<p></p>')
    host.innerHTML = ''
  }

  let safetyCounter = 0
  while (queue.length > 0 && safetyCounter < 400) {
    safetyCounter++
    const block = queue.shift()!

    const blockClone = block.cloneNode(true) as HTMLElement
    host.appendChild(blockClone)

    if (host.scrollHeight <= maxH) {
      continue
    }

    // Overflowed! Remove the block we just tried to append
    host.removeChild(blockClone)

    const tag = block.tagName.toUpperCase()

    // Case 1: Lists (UL / OL) — split by LI boundaries first
    if ((tag === 'UL' || tag === 'OL') && block.children.length > 1) {
      const listItems = Array.from(block.children) as HTMLElement[]
      const fittingList = block.cloneNode(false) as HTMLElement
      host.appendChild(fittingList)

      let splitIdx = 0
      for (let i = 0; i < listItems.length; i++) {
        const liClone = listItems[i].cloneNode(true) as HTMLElement
        fittingList.appendChild(liClone)
        if (host.scrollHeight > maxH) {
          fittingList.removeChild(liClone)
          break
        }
        splitIdx = i + 1
      }

      if (splitIdx === 0) {
        host.removeChild(fittingList)
        if (host.children.length > 0) {
          flushCurrentPage()
          queue.unshift(block)
          continue
        } else {
          // Single list item is larger than an entire empty page — put first LI and continue
          const firstLi = listItems[0]
          const singleList = block.cloneNode(false) as HTMLElement
          singleList.appendChild(firstLi.cloneNode(true))
          host.appendChild(singleList)
          flushCurrentPage()

          const restList = block.cloneNode(false) as HTMLElement
          if (tag === 'OL') {
            const prevStart = parseInt(block.getAttribute('start') || '1', 10)
            restList.setAttribute('start', String(prevStart + 1))
          }
          for (let j = 1; j < listItems.length; j++) {
            restList.appendChild(listItems[j].cloneNode(true))
          }
          if (restList.children.length > 0) {
            queue.unshift(restList)
          }
          continue
        }
      } else {
        flushCurrentPage()
        if (splitIdx < listItems.length) {
          const restList = block.cloneNode(false) as HTMLElement
          if (tag === 'OL') {
            const prevStart = parseInt(block.getAttribute('start') || '1', 10)
            restList.setAttribute('start', String(prevStart + splitIdx))
          }
          for (let j = splitIdx; j < listItems.length; j++) {
            restList.appendChild(listItems[j].cloneNode(true))
          }
          queue.unshift(restList)
        }
        continue
      }
    }

    // Case 2: Split text-bearing block (P, H1..H3, BLOCKQUOTE, etc.) at exact word token boundary
    const { totalTokens } = collectTextTokens(block)
    if (totalTokens > 2) {
      let low = 1
      let high = totalTokens - 1
      let best = 0

      while (low <= high) {
        const mid = Math.floor((low + high) / 2)
        const testSlice = sliceElementByTokenRange(block, 0, mid)
        host.appendChild(testSlice)
        const fits = host.scrollHeight <= maxH
        host.removeChild(testSlice)
        if (fits) {
          best = mid
          low = mid + 1
        } else {
          high = mid - 1
        }
      }

      // Require at least a couple tokens if current page already has blocks, otherwise avoid orphaned tiny 1-word splits unless page is empty
      const minFit = host.children.length > 0 ? 3 : 1
      if (best >= minFit) {
        const fitSlice = sliceElementByTokenRange(block, 0, best)
        fitSlice.setAttribute('data-split-head', 'true')
        host.appendChild(fitSlice)
        flushCurrentPage()

        const remainder = sliceElementByTokenRange(block, best, totalTokens)
        remainder.setAttribute('data-split-cont', 'true')
        if (!isEffectivelyEmptyBlock(remainder)) {
          queue.unshift(remainder)
        }
        continue
      }
    }

    // Case 3: Could not fit even part of block on current page
    if (host.children.length > 0) {
      flushCurrentPage()
      queue.unshift(block)
    } else {
      // Page was already empty — force-place block so we never drop content or loop infinitely
      host.appendChild(blockClone)
      flushCurrentPage()
    }
  }

  if (host.innerHTML.trim().length > 0) {
    flushCurrentPage()
  }

  return pages.length > 0 ? pages : ['<p></p>']
}

/**
 * Reassembles paginated page fragments back into seamless canonical chapter HTML,
 * merging split paragraph continuations (`data-split-cont`) and split `<ol>` lists.
 */
export function mergePaginatedPagesToHtml(pagesHtml: string[]): string {
  if (pagesHtml.length === 0) return '<p></p>'
  const parser = new DOMParser()
  const mergedWrapper = document.createElement('div')

  for (const pageHtml of pagesHtml) {
    const doc = parser.parseFromString(`<div>${pageHtml || ''}</div>`, 'text/html')
    const wrapper = doc.body.firstElementChild
    if (!wrapper) continue

    const children = Array.from(wrapper.children) as HTMLElement[]
    for (const el of children) {
      const lastMerged = mergedWrapper.lastElementChild as HTMLElement | null

      // Skip trailing synthetic blank paragraphs if other pages follow/precede meaningfully
      if (el.getAttribute('data-split-cont') === 'true' && lastMerged) {
        // Rejoin split paragraph text smoothly with a space
        const needsSpace =
          !(lastMerged.textContent ?? '').endsWith(' ') &&
          !(el.textContent ?? '').startsWith(' ')
        if (needsSpace) {
          lastMerged.appendChild(document.createTextNode(' '))
        }
        while (el.firstChild) {
          lastMerged.appendChild(el.firstChild)
        }
        lastMerged.removeAttribute('data-split-head')
        continue
      }

      if (
        (el.tagName === 'OL' || el.tagName === 'UL') &&
        lastMerged &&
        lastMerged.tagName === el.tagName &&
        el.hasAttribute('start')
      ) {
        while (el.firstChild) {
          lastMerged.appendChild(el.firstChild)
        }
        continue
      }

      const cloned = el.cloneNode(true) as HTMLElement
      cloned.removeAttribute('data-split-head')
      cloned.removeAttribute('data-split-cont')
      mergedWrapper.appendChild(cloned)
    }
  }

  const out = mergedWrapper.innerHTML.trim()
  return out.length > 0 ? out : '<p></p>'
}

export function countWordsAndChars(html: string): TextCounts {
  if (!html) return { words: 0, characters: 0 }
  const div = document.createElement('div')
  div.innerHTML = html
  const text = (div.textContent ?? '').replace(/\u00A0/g, ' ').trim()
  if (!text) return { words: 0, characters: 0 }
  const words = text.split(/\s+/).filter(Boolean).length
  const characters = text.length
  return { words, characters }
}

export function htmlToPlainText(html: string): string {
  if (!html) return ''
  const div = document.createElement('div')
  div.innerHTML = html
  const blocks = div.querySelectorAll('p, h1, h2, h3, li, blockquote')
  if (blocks.length > 0) {
    const lines: string[] = []
    blocks.forEach((b) => {
      const t = (b.textContent ?? '').trim()
      if (t) lines.push(t)
    })
    return lines.join('\n\n')
  }
  return (div.textContent ?? '').trim()
}

/**
 * Inserts arbitrary formatted HTML fragments into an existing page HTML document
 * at the exact character offset of the cursor, safely splitting text nodes and preserving
 * all parent formatting wrappers.
 */
export function insertHtmlAtTextOffset(
  targetHtml: string,
  insertedHtml: string,
  textOffset: number
): string {
  if (!targetHtml || targetHtml === '<p></p>' || targetHtml === '<p><br></p>') return insertedHtml || '<p></p>'
  if (!insertedHtml || insertedHtml === '<p></p>' || insertedHtml === '<p><br></p>') return targetHtml

  try {
    const parser = new DOMParser()
    const targetDoc = parser.parseFromString(`<div>${targetHtml}</div>`, 'text/html')
    const targetRoot = targetDoc.body.firstElementChild as HTMLElement | null
    if (!targetRoot) return `${targetHtml}${insertedHtml}`

    const insertDoc = parser.parseFromString(`<div>${insertedHtml}</div>`, 'text/html')
    const insertRoot = insertDoc.body.firstElementChild as HTMLElement | null
    if (!insertRoot || insertRoot.childNodes.length === 0) return `${targetHtml}${insertedHtml}`

    const plainLen = (targetRoot.textContent ?? '').length
    if (textOffset <= 0) {
      while (insertRoot.lastChild) {
        targetRoot.insertBefore(insertRoot.lastChild, targetRoot.firstChild)
      }
      return targetRoot.innerHTML
    }

    if (textOffset >= plainLen) {
      while (insertRoot.firstChild) {
        targetRoot.appendChild(insertRoot.firstChild)
      }
      return targetRoot.innerHTML
    }

    // Check if inserted content has block-level tags
    const hasBlocks = insertRoot.querySelector('p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, div') !== null

    if (!hasBlocks) {
      // Pure inline insertion into the text node at textOffset
      const walker = targetDoc.createTreeWalker(targetRoot, NodeFilter.SHOW_TEXT)
      let remaining = textOffset
      let current = walker.nextNode() as Text | null
      while (current) {
        const len = current.nodeValue?.length ?? 0
        if (remaining <= len) {
          const splitOffset = Math.max(0, Math.min(remaining, len))
          const secondHalf = current.splitText(splitOffset)
          const parent = current.parentNode
          if (parent) {
            while (insertRoot.firstChild) {
              parent.insertBefore(insertRoot.firstChild, secondHalf)
            }
          }
          return targetRoot.innerHTML
        }
        remaining -= len
        current = walker.nextNode() as Text | null
      }
      while (insertRoot.firstChild) {
        targetRoot.appendChild(insertRoot.firstChild)
      }
      return targetRoot.innerHTML
    }

    // Block-level insertion: find the top-level block containing textOffset
    const blocks = Array.from(targetRoot.children) as HTMLElement[]
    let accumulated = 0
    let targetBlock: HTMLElement | null = null
    let offsetInBlock = 0

    for (const b of blocks) {
      const bLen = (b.textContent ?? '').length
      if (textOffset <= accumulated + bLen) {
        targetBlock = b
        offsetInBlock = Math.max(0, textOffset - accumulated)
        break
      }
      accumulated += bLen
    }

    if (!targetBlock) {
      while (insertRoot.firstChild) {
        targetRoot.appendChild(insertRoot.firstChild)
      }
      return targetRoot.innerHTML
    }

    if (offsetInBlock <= 0) {
      while (insertRoot.firstChild) {
        targetRoot.insertBefore(insertRoot.firstChild, targetBlock)
      }
      return targetRoot.innerHTML
    }

    if (offsetInBlock >= (targetBlock.textContent ?? '').length) {
      const ref = targetBlock.nextSibling
      while (insertRoot.firstChild) {
        targetRoot.insertBefore(insertRoot.firstChild, ref)
      }
      return targetRoot.innerHTML
    }

    // Split targetBlock at offsetInBlock into head and tail using DOM Range
    const range = targetDoc.createRange()
    range.selectNodeContents(targetBlock)

    const w = targetDoc.createTreeWalker(targetBlock, NodeFilter.SHOW_TEXT)
    let rem = offsetInBlock
    let n = w.nextNode() as Text | null
    while (n) {
      const l = n.nodeValue?.length ?? 0
      if (rem <= l) {
        range.setEnd(n, rem)
        break
      }
      rem -= l
      n = w.nextNode() as Text | null
    }

    const headFragment = range.cloneContents()
    range.selectNodeContents(targetBlock)
    if (n) {
      range.setStart(n, rem)
    }
    const tailFragment = range.extractContents()

    targetBlock.innerHTML = ''
    targetBlock.appendChild(headFragment)

    const newTailBlock = targetBlock.cloneNode(false) as HTMLElement
    newTailBlock.appendChild(tailFragment)

    const ref = targetBlock.nextSibling
    while (insertRoot.firstChild) {
      targetRoot.insertBefore(insertRoot.firstChild, ref)
    }
    if ((newTailBlock.textContent ?? '').trim().length > 0) {
      targetRoot.insertBefore(newTailBlock, ref)
    }

    return targetRoot.innerHTML
  } catch {
    return `${targetHtml}${insertedHtml}`
  }
}


