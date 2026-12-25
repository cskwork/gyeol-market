import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { apiPost, clearTokens } from './api'
import { clearCheckoutDraft } from './checkoutDraft'

export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return async () => {
    // Revoke the server-side refresh tokens first; a failure (e.g. already expired)
    // must not keep the user signed in locally.
    await apiPost('/auth/logout').catch(() => undefined)
    // Leave the member pages first, or they would redirect to the login page.
    navigate('/')
    clearTokens()
    clearCheckoutDraft()
    queryClient.clear()
  }
}
