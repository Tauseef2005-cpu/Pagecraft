import React, { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, X } from 'lucide-react'
import { COVER_PRESETS } from '../../constants/typography'
import type { Book, BookCollection, CoverPresetId } from '../../types/library'
import { BookCoverThumb } from './BookCoverThumb'

interface BookModalProps {
  isOpen: boolean
  editingBook: Book | null
  collections: BookCollection[]
  defaultCollectionId: string
  onClose: () => void
  onSave: (data: {
    title: string
    subtitle: string
    author: string
    collectionId: string
    coverPreset: CoverPresetId
    coverImage?: string
  }) => void
}

export const BookModal: React.FC<BookModalProps> = ({
  isOpen,
  editingBook,
  collections,
  defaultCollectionId,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [author, setAuthor] = useState('')
  const [collectionId, setCollectionId] = useState(defaultCollectionId)
  const [coverPreset, setCoverPreset] = useState<CoverPresetId>('burgundy-gold')
  const [coverImage, setCoverImage] = useState<string>('')
  const imgInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    if (editingBook) {
      setTitle(editingBook.title)
      setSubtitle(editingBook.subtitle ?? '')
      setAuthor(editingBook.author ?? '')
      setCollectionId(editingBook.collectionId)
      setCoverPreset(editingBook.coverPreset)
      setCoverImage(editingBook.coverImage ?? '')
    } else {
      setTitle('')
      setSubtitle('')
      setAuthor('')
      setCollectionId(
        defaultCollectionId === 'all' || defaultCollectionId === 'recent'
          ? collections[0]?.id ?? 'col_reading'
          : defaultCollectionId
      )
      setCoverPreset('burgundy-gold')
      setCoverImage('')
    }
  }, [isOpen, editingBook, defaultCollectionId, collections])

  if (!isOpen) return null

  const handleImageFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverImage(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#b8862d]/45 bg-[#1a0f08] text-[#f4e5c7] shadow-[0_24px_70px_rgba(0,0,0,0.9)]">
        <div className="flex items-center justify-between border-b border-[#b8862d]/25 px-6 py-4">
          <h2
            className="text-lg font-semibold text-[#f8e4b8]"
            style={{ fontFamily: "'Cinzel', Georgia, serif" }}
          >
            {editingBook ? 'Edit Volume Details' : 'Bind a New Book'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#cbb07b] hover:bg-[#341d0d] hover:text-[#ffe5ae]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return
            onSave({
              title: title.trim(),
              subtitle: subtitle.trim(),
              author: author.trim(),
              collectionId,
              coverPreset,
              coverImage: coverImage.trim() || undefined,
            })
          }}
          className="grid gap-6 p-6 sm:grid-cols-[190px_1fr]"
        >
          {/* Live Miniature 3D Cover Preview */}
          <div className="flex flex-col items-center gap-3">
            <div className="w-40">
              <BookCoverThumb
                title={title || 'Untitled Volume'}
                subtitle={subtitle}
                author={author}
                coverPreset={coverPreset}
                coverImage={coverImage || undefined}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="flex items-center gap-1 rounded-lg border border-[#b8862d]/35 bg-[#29170b] px-2.5 py-1.5 text-[11px] text-[#edd5a4] hover:border-[#dfb25b]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Upload Cover
              </button>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  title="Remove custom cover image"
                  className="rounded-lg border border-[#96363c]/50 bg-[#3a1216] p-1.5 text-[#f2b5b5] hover:bg-[#52181d]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleImageFile(file)
              }}
            />
          </div>

          {/* Metadata & Leather Binding Form */}
          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#d8b878]">
                Book Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Distributed Systems Field Notes"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#b8862d]/35 bg-[#120a05] px-3 py-2 text-sm text-[#f7e7c6] focus:border-[#dfb25b] focus:outline-none"
                autoFocus
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#d8b878]">
                  Subtitle / Description
                </label>
                <input
                  type="text"
                  placeholder="Optional subtitle..."
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-[#b8862d]/35 bg-[#120a05] px-3 py-2 text-xs text-[#f7e7c6] focus:border-[#dfb25b] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#d8b878]">
                  Author / Label
                </label>
                <input
                  type="text"
                  placeholder="e.g., Personal Archive"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full rounded-lg border border-[#b8862d]/35 bg-[#120a05] px-3 py-2 text-xs text-[#f7e7c6] focus:border-[#dfb25b] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#d8b878]">
                Collection
              </label>
              <select
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="w-full rounded-lg border border-[#b8862d]/35 bg-[#120a05] px-3 py-2 text-xs text-[#f7e7c6] focus:border-[#dfb25b] focus:outline-none"
              >
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#d8b878]">
                Leather Binding &amp; Foil Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {COVER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCoverPreset(p.id)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-all ${
                      coverPreset === p.id
                        ? 'border-[#e4ba67] bg-[#2e1a0d] text-[#ffe8ba] shadow'
                        : 'border-[#b8862d]/25 bg-[#140b05] text-[#cbb07b] hover:border-[#b8862d]/55'
                    }`}
                  >
                    <span
                      className="h-4 w-3 shrink-0 rounded-xs border border-[#e4ba67]/50"
                      style={{ background: p.bgGradient }}
                    />
                    <span className="truncate">{p.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#d8b878]">
                Custom Cover Image URL (optional)
              </label>
              <input
                type="url"
                placeholder="https://... (or use Upload Cover button)"
                value={coverImage.startsWith('data:') ? '' : coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                className="w-full rounded-lg border border-[#b8862d]/30 bg-[#120a05] px-3 py-1.5 text-xs text-[#f7e7c6] focus:border-[#dfb25b] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 border-t border-[#b8862d]/20 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#b8862d]/30 px-4 py-2 text-xs text-[#d6ba84] hover:bg-[#2a170b]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-r from-[#c89639] to-[#dfaf54] px-5 py-2 text-xs font-semibold text-[#1a0d04] shadow-lg transition-transform hover:scale-[1.02]"
              >
                {editingBook ? 'Save Changes' : 'Create & Open Book'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

