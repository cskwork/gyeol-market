import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

/**
 * networkMode 'always': the default pauses requests while the browser reports it
 * is offline, which leaves pages without data and without an error to explain it.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        networkMode: 'always',
        // The answer to a refused request does not change by asking again.
        retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status < 500),
      },
      mutations: { networkMode: 'always' },
    },
  })
}
