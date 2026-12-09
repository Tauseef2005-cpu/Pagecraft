import React from 'react'
import { COVER_PRESETS } from '../../constants/typography'
import type { CoverPresetId } from '../../types/library'

interface BookCoverThumbProps {
  title: string
  subtitle?: string
  author?: string
  coverPreset: CoverPresetId
  coverImage?: string
  className?: string
}

export const BookCoverThumb: React.FC<BookCoverThumbProps> = ({
  title,
  subtitle,
  author,
  coverPreset,
  coverImage,
  className = '',
}) => {
  const preset = COVER_PRESETS.find((p) => p.id === coverPreset) ?? COVER_PRESETS[0]

  return (
    <div
      className={`group relative aspect-[3/4] w-full overflow-hidden rounded-r-lg rounded-l-[3px] shadow-[0_14px_28px_rgba(0,0,0,0.65)] transition-transform duration-300 ${className}`}
      style={{
        background: coverImage ? '#1e120a' : preset.bgGradient,
        border: `1px solid ${preset.accentGold}55`,
      }}
    >
      {/* Custom uploaded/URL cover image */}
      {coverImage && (
        <>
          <img
            src={coverImage}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/45" />
        </>
      )}

      {/* Tactile Spine Ridges on the Left Edge */}
      <div
        className="pointer-events-none absolute top-0 bottom-0 left-0 w-[14px]"
        style={{
          background: `linear-gradient(90deg, rgba(0,0,0,0.45) 0%, ${preset.spineColor}dd 45%, rgba(255,220,150,0.14) 85%, rgba(0,0,0,0.4) 100%)`,
          borderRight: `1px solid ${preset.accentGold}44`,
        }}
      >
        <div className="mt-6 h-[2px] w-full bg-[#e4bc69]/35" />
        <div className="mt-10 h-[2px] w-full bg-[#e4bc69]/35" />
        <div className="mt-24 h-[2px] w-full bg-[#e4bc69]/35" />
        <div className="mt-10 h-[2px] w-full bg-[#e4bc69]/35" />
      </div>

      {/* Aged Parchment Page Thickness Edge on the Right */}
      <div
        className="pointer-events-none absolute top-[4px] right-0 bottom-[4px] w-[4px] rounded-r-sm opacity-85"
        style={{
          background:
            'repeating-linear-gradient(90deg, #dfcaa2 0px, #bfa476 1px, #e9d7b5 2px)',
        }}
      />

      {/* Gold Foil Decorative Frame */}
      <div
        className="pointer-events-none absolute inset-3 left-5 rounded-[2px]"
        style={{ border: `1px solid ${preset.accentGold}66` }}
      />
      <div
        className="pointer-events-none absolute inset-[16px] left-[24px] rounded-[1px]"
        style={{ border: `0.5px solid ${preset.accentGold}36` }}
      />

      {/* Brass Corner Accents */}
      <span
        className="pointer-events-none absolute top-2 right-2 h-2.5 w-2.5 border-t-2 border-r-2"
        style={{ borderColor: preset.accentGold }}
      />
      <span
        className="pointer-events-none absolute right-2 bottom-2 h-2.5 w-2.5 border-r-2 border-b-2"
        style={{ borderColor: preset.accentGold }}
      />

      {/* Embossed Foil Title & Metadata */}
      <div className="relative z-10 flex h-full flex-col justify-between p-5 pl-7 text-center">
        <div className="pt-2">
          <div
            className="mx-auto mb-2 h-[1px] w-12 opacity-60"
            style={{ backgroundColor: preset.accentGold }}
          />
          <h3
            className="line-clamp-3 text-sm leading-snug font-bold tracking-wide drop-shadow sm:text-[15px]"
            style={{
              fontFamily: "'Cinzel', Georgia, serif",
              color: preset.textColor,
            }}
          >
            {title}
          </h3>
          {subtitle && (
            <p
              className="mt-1.5 line-clamp-2 text-[11px] italic opacity-85"
              style={{
                fontFamily: "'EB Garamond', Georgia, serif",
                color: preset.textColor,
              }}
            >
              {subtitle}
            </p>
          )}
        </div>

        <div className="pb-1">
          <div
            className="mx-auto mb-1.5 h-[1px] w-8 opacity-50"
            style={{ backgroundColor: preset.accentGold }}
          />
          <span
            className="block truncate text-[10px] tracking-[0.18em] uppercase opacity-80"
            style={{
              fontFamily: "'Cinzel', Georgia, serif",
              color: preset.accentGold,
            }}
          >
            {author || 'Codex Antiqua'}
          </span>
        </div>
      </div>
    </div>
  )
}

