import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { BookScreen } from './components/book/BookScreen'
import { LibraryHome } from './components/library/LibraryHome'
import { ensureInitialLibrarySeeded, updateBook } from './db/database'

export function App() {
  const [ready, setReady] = useState(false)
  const [activeRoute, setActiveRoute] = useState<{
    bookId: string
    chapterId?: string
  } | null>(() => {
    // Support preserving active book across browser refresh via URL hash (#book=id)
    const hash = typeof window !== 'undefined' ? window.location.hash : ''
    const match = hash.match(/^#book=([^&]+)(?:&chapter=([^&]+))?/)
    if (match) {
      return {
        bookId: decodeURIComponent(match[1]),
        chapterId: match[2] ? decodeURIComponent(match[2]) : undefined,
      }
    }
    return null
  })

  useEffect(() => {
    void ensureInitialLibrarySeeded().then(() => setReady(true))
  }, [])

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash
      const match = hash.match(/^#book=([^&]+)(?:&chapter=([^&]+))?/)
      if (match) {
        setActiveRoute({
          bookId: decodeURIComponent(match[1]),
          chapterId: match[2] ? decodeURIComponent(match[2]) : undefined,
        })
      } else {
        setActiveRoute(null)
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const handleOpenBook = (bookId: string, chapterId?: string) => {
    void updateBook(bookId, { lastOpenedAt: Date.now() })
    const hash = chapterId
      ? `#book=${encodeURIComponent(bookId)}&chapter=${encodeURIComponent(chapterId)}`
      : `#book=${encodeURIComponent(bookId)}`
    window.location.hash = hash
    setActiveRoute({ bookId, chapterId })
  }

  const handleBackToLibrary = () => {
    window.location.hash = ''
    setActiveRoute(null)
  }

  if (!ready) {
    return (
      <div className="walnut-desk-surface flex min-h-screen items-center justify-center text-[#eed7ab]">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-[#dfb25b]" />
          <span>Preparing Codex Antiqua...</span>
        </div>
      </div>
    )
  }

  if (activeRoute) {
    return (
      <BookScreen
        key={activeRoute.bookId}
        bookId={activeRoute.bookId}
        initialChapterId={activeRoute.chapterId}
        onBackToLibrary={handleBackToLibrary}
      />
    )
  }

  return <LibraryHome onOpenBook={handleOpenBook} />
}

export default App
