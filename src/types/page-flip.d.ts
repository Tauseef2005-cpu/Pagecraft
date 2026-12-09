declare module 'page-flip' {
  export type FlipCorner = 'top' | 'bottom'
  export type FlippingState = 'user_fold' | 'fold_corner' | 'flipping' | 'read'
  export type Orientation = 'portrait' | 'landscape'

  export interface FlipSetting {
    startPage?: number
    size?: 'fixed' | 'stretch'
    width: number
    height: number
    minWidth?: number
    maxWidth?: number
    minHeight?: number
    maxHeight?: number
    drawShadow?: boolean
    flippingTime?: number
    usePortrait?: boolean
    startZIndex?: number
    autoSize?: boolean
    maxShadowOpacity?: number
    showCover?: boolean
    mobileScrollSupport?: boolean
    clickEventForward?: boolean
    useMouseEvents?: boolean
    swipeDistance?: number
    showPageCorners?: boolean
    disableFlipByClick?: boolean
  }

  export interface FlipEvent {
    data: number | string
    object: PageFlip
  }

  export class PageFlip {
    constructor(inBlock: HTMLElement, setting: FlipSetting)
    loadFromHTML(items: NodeListOf<HTMLElement> | HTMLElement[]): void
    updateFromHtml(items: NodeListOf<HTMLElement> | HTMLElement[]): void
    destroy(): void
    update(): void
    clear(): void
    turnToPrevPage(): void
    turnToNextPage(): void
    turnToPage(page: number): void
    flipNext(corner?: FlipCorner): void
    flipPrev(corner?: FlipCorner): void
    flip(page: number, corner?: FlipCorner): void
    getPageCount(): number
    getCurrentPageIndex(): number
    getOrientation(): Orientation
    getState(): FlippingState
    on(eventName: 'flip' | 'changeOrientation' | 'changeState' | 'init' | 'update', callback: (e: FlipEvent) => void): void
    off(eventName: string): void
  }
}

