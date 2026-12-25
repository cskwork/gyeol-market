import { useEffect, useState, type ReactNode } from 'react'

/** One short message at a time; it stays longer when it carries an action. */
export function useToast() {
  const [toast, setToast] = useState<{ message: string; action?: ReactNode } | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.action ? 7000 : 3500)
    return () => clearTimeout(timer)
  }, [toast])
  return {
    toast,
    show: (message: string, action?: ReactNode) => setToast({ message, action }),
    hide: () => setToast(null),
  }
}
