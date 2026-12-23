import { useEffect } from 'react'

const DEFAULT_TITLE = document.title

/** Names the browser tab, history entry and screen reader page announcement. */
export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} | 루네픽` : DEFAULT_TITLE
  }, [title])
}
