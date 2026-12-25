import { useRef } from 'react'
import { useMutation, type UseMutationOptions } from '@tanstack/react-query'

/**
 * A mutation behind a button. Disabling the button takes effect only after the next
 * render, so the second click of a double click could still run the action twice;
 * calls made while one is running are ignored here.
 */
export function useAction<Data, Variables = void>(options: UseMutationOptions<Data, Error, Variables>) {
  const running = useRef(false)
  const mutation = useMutation<Data, Error, Variables>({
    ...options,
    onSettled: async (...args) => {
      try {
        await options.onSettled?.(...args)
      } finally {
        running.current = false
      }
    },
  })
  return {
    ...mutation,
    mutate: (variables: Variables) => {
      if (running.current) return
      running.current = true
      mutation.mutate(variables)
    },
  }
}
