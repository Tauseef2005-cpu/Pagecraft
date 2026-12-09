export const PAGE_PADDING = {
  top: 46,
  bottom: 44,
  outer: 34,
  inner: 26,
} as const

export function computeContentDimensions(pageWidth: number, pageHeight: number) {
  return {
    contentWidth: Math.max(140, pageWidth - PAGE_PADDING.outer - PAGE_PADDING.inner),
    contentHeight: Math.max(160, pageHeight - PAGE_PADDING.top - PAGE_PADDING.bottom),
  }
}

