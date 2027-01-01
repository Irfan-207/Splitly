import { useEffect } from 'react'
import type { SheetType } from '../types'

export function useModalFocus(sheet: SheetType | null) {
  useEffect(() => {
    if (!sheet) return
    const dialog = document.querySelector<HTMLElement>('.modal-backdrop > .sheet')
    if (!dialog) return

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const heading = dialog.querySelector('h2')
    if (heading) {
      heading.id ||= 'splitly-active-dialog-title'
      dialog.setAttribute('aria-labelledby', heading.id)
    }
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1')

    const focusableElements = () =>
      [
        ...dialog.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ),
      ].filter((element) => element.getClientRects().length > 0)
    const firstInput = [
      ...dialog.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled])',
      ),
    ].find((element) => element.getClientRects().length > 0)
    const initialFocus = firstInput || focusableElements()[0] || dialog
    initialFocus.focus({ preventScroll: true })

    const containFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const focusable = focusableElements()
      if (focusable.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (
        event.shiftKey &&
        (document.activeElement === first || !dialog.contains(document.activeElement))
      ) {
        event.preventDefault()
        last.focus()
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !dialog.contains(document.activeElement))
      ) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', containFocus)
    return () => {
      document.removeEventListener('keydown', containFocus)
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [sheet])
}
