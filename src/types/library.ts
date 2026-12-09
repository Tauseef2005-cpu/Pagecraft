export type CoverPresetId =
  | 'burgundy-gold'
  | 'emerald-brass'
  | 'midnight-velvet'
  | 'sepia-folio'
  | 'obsidian-gilt'
  | 'amber-parchment'

export type ReadingTheme = 'parchment' | 'night'

export type SortOption =
  | 'recent-opened'
  | 'recent-modified'
  | 'alphabetical'
  | 'created-newest'

export type ParagraphSpacingPreset = 'compact' | 'normal' | 'relaxed' | 'spacious'

export interface BookCollection {
  id: string
  name: string
  description?: string
  color: string
  isDefault?: boolean
  order: number
  createdAt: number
}

export interface Book {
  id: string
  title: string
  subtitle?: string
  author?: string
  collectionId: string
  coverPreset: CoverPresetId
  coverImage?: string // Data URL or external URL
  createdAt: number
  updatedAt: number
  lastOpenedAt: number
  lastChapterId?: string
  lastPageIndex?: number
}

export interface Chapter {
  id: string
  bookId: string
  title: string
  description: string
  order: number
  hasCoverPage: boolean
  contentHtml: string
  defaultFont: string
  defaultFontSize: number
  lineSpacing: number
  paragraphSpacing: ParagraphSpacingPreset
  lastPageIndex: number // 0-based page offset within this chapter
  pageCount: number
  wordCount: number
  characterCount: number
  createdAt: number
  updatedAt: number
}

export interface Bookmark {
  id: string
  bookId: string
  chapterId: string
  chapterPageOffset: number
  globalPageNumber: number // 1-based display number at creation
  label: string
  snippet: string
  createdAt: number
}

export interface PersonalNote {
  id: string
  bookId: string
  chapterId?: string
  pageNumber?: number
  title: string
  body: string
  createdAt: number
  updatedAt: number
}

export interface AppSettings {
  id: 'singleton'
  readingTheme: ReadingTheme
  lastBookId?: string
}

export interface PaginatedBookPage {
  globalIndex: number // 0-based across entire book
  pageNumber: number // 1-based
  chapterId: string
  chapterTitle: string
  chapterOrder: number
  chapterPageOffset: number // 0-based inside chapter
  isChapterCover: boolean
  chapterDescription?: string
  chapterRomanNumeral?: string
  html: string
  defaultFont: string
  defaultFontSize: number
  lineSpacing: number
  paragraphSpacing: ParagraphSpacingPreset
  side: 'left' | 'right'
}

export interface LibraryBackupPayload {
  version: number
  exportedAt: number
  collections: BookCollection[]
  books: Book[]
  chapters: Chapter[]
  bookmarks: Bookmark[]
  notes: PersonalNote[]
}

export interface GlobalSearchHit {
  bookId: string
  bookTitle: string
  chapterId: string
  chapterTitle: string
  snippet: string
  matchCount: number
}

