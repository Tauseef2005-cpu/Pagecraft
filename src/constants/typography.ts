import type { CoverPresetId, ParagraphSpacingPreset } from '../types/library'

export interface FontOption {
  label: string
  value: string
  category: 'serif' | 'sans' | 'mono'
}

export const FONT_OPTIONS: FontOption[] = [
  { label: 'Times New Roman', value: "'Times New Roman', Times, serif", category: 'serif' },
  { label: 'Georgia', value: "Georgia, 'Crimson Pro', serif", category: 'serif' },
  { label: 'Garamond', value: "'EB Garamond', Garamond, 'Cormorant Garamond', serif", category: 'serif' },
  { label: 'Palatino Linotype', value: "'Palatino Linotype', 'Book Antiqua', Palatino, serif", category: 'serif' },
  { label: 'Cambria', value: "Cambria, 'Crimson Pro', Georgia, serif", category: 'serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif', category: 'sans' },
  { label: 'Calibri', value: "Calibri, 'Inter', sans-serif", category: 'sans' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif', category: 'sans' },
  { label: 'Courier New', value: "'Courier New', Courier, monospace", category: 'mono' },
]

export const FONT_SIZES = [10, 12, 14, 16, 18, 20, 22, 24, 28, 32] as const

export const LINE_SPACINGS = [
  { label: 'Tight (1.15)', value: 1.15 },
  { label: 'Classic (1.4)', value: 1.4 },
  { label: 'Book (1.6)', value: 1.6 },
  { label: 'Relaxed (1.8)', value: 1.8 },
  { label: 'Double (2.0)', value: 2.0 },
  { label: 'Spacious (2.3)', value: 2.3 },
] as const

export const PARAGRAPH_SPACING_MAP: Record<ParagraphSpacingPreset, { label: string; em: string }> = {
  compact: { label: 'Compact', em: '0.35em' },
  normal: { label: 'Normal', em: '0.75em' },
  relaxed: { label: 'Relaxed', em: '1.15em' },
  spacious: { label: 'Spacious', em: '1.6em' },
}

export const INK_COLORS = [
  { label: 'Antique Espresso', value: '#2b1b0e' },
  { label: 'Charcoal Ink', value: '#1c1917' },
  { label: 'Warm Sepia', value: '#5c3a1e' },
  { label: 'Crimson Rubric', value: '#8b1e24' },
  { label: 'Royal Cobalt', value: '#1e3a6d' },
  { label: 'Forest Sage', value: '#224b35' },
  { label: 'Burnished Gold', value: '#8c6216' },
  { label: 'Imperial Plum', value: '#532559' },
] as const

export const HIGHLIGHT_COLORS = [
  { label: 'Warm Amber', value: 'rgba(245, 196, 81, 0.42)' },
  { label: 'Rose Parchment', value: 'rgba(225, 118, 126, 0.34)' },
  { label: 'Sage Wash', value: 'rgba(122, 184, 134, 0.34)' },
  { label: 'Sky Ink', value: 'rgba(116, 168, 224, 0.34)' },
  { label: 'Lavender', value: 'rgba(176, 140, 219, 0.34)' },
] as const

export interface CoverPresetMeta {
  id: CoverPresetId
  name: string
  bgGradient: string
  spineColor: string
  accentGold: string
  textColor: string
}

export const COVER_PRESETS: CoverPresetMeta[] = [
  {
    id: 'burgundy-gold',
    name: 'Imperial Burgundy Leather',
    bgGradient: 'linear-gradient(145deg, #4b1218 0%, #310a0f 55%, #1d0508 100%)',
    spineColor: '#26070b',
    accentGold: '#dfb25b',
    textColor: '#f5dc9e',
  },
  {
    id: 'emerald-brass',
    name: 'Botanical Emerald Folio',
    bgGradient: 'linear-gradient(145deg, #133827 0%, #0b2419 55%, #06160f 100%)',
    spineColor: '#071b12',
    accentGold: '#d8b062',
    textColor: '#efe2bd',
  },
  {
    id: 'midnight-velvet',
    name: 'Midnight Sapphire Tome',
    bgGradient: 'linear-gradient(145deg, #162442 0%, #0e172c 55%, #080d1b 100%)',
    spineColor: '#0a1122',
    accentGold: '#e0ba6c',
    textColor: '#f0e2be',
  },
  {
    id: 'sepia-folio',
    name: 'Aged Walnut Calfskin',
    bgGradient: 'linear-gradient(145deg, #4f311b 0%, #341e10 55%, #201208 100%)',
    spineColor: '#26150a',
    accentGold: '#dbb15f',
    textColor: '#f6e1b2',
  },
  {
    id: 'obsidian-gilt',
    name: 'Obsidian & Gilt Archive',
    bgGradient: 'linear-gradient(145deg, #272220 0%, #171413 55%, #0c0a09 100%)',
    spineColor: '#110e0d',
    accentGold: '#e5bf6f',
    textColor: '#f5dfb1',
  },
  {
    id: 'amber-parchment',
    name: 'Vellum & Honey Buckram',
    bgGradient: 'linear-gradient(145deg, #744d24 0%, #523315 55%, #37210c 100%)',
    spineColor: '#3f2610',
    accentGold: '#f0cc7c',
    textColor: '#fff0ca',
  },
]

export function toRomanNumeral(num: number): string {
  if (num <= 0 || num > 3999) return String(num)
  const table: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let n = num
  let result = ''
  for (const [val, sym] of table) {
    while (n >= val) {
      result += sym
      n -= val
    }
  }
  return result
}

