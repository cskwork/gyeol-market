import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { getAccessToken } from './api'
import { addWishlist, listWishlist, removeWishlist } from './wishlist'
import type { PageMeta, WishlistItem } from './types'

const KEY = ['wishlist']
type WishlistPage = { data: WishlistItem[]; meta: PageMeta | undefined }

export function useWishlistItems() {
  return useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => listWishlist({ page: 0, size: 100 }, signal),
    enabled: Boolean(getAccessToken()),
  })
}

/** Heart state of one product. Visitors are sent to sign in and brought back. */
export function useWishlistToggle(productId: number) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const queryClient = useQueryClient()
  const { data } = useWishlistItems()

  const mutation = useMutation({
    mutationFn: (add: boolean) => (add ? addWishlist(productId) : removeWishlist(productId)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
    onSuccess: (_result, add) => {
      if (add) return
      // Drop the card at once instead of after the reload.
      queryClient.setQueryData<WishlistPage>(KEY, (old) => old && {
        ...old, data: old.data.filter((item) => item.productId !== productId),
      })
    },
  })

  const saved = data?.data.some((item) => item.productId === productId) ?? false
  // While saving, show what was asked for; a failure falls back to the saved state.
  const wished = mutation.isPending ? mutation.variables : saved
  const toggle = () => {
    if (!getAccessToken()) navigate('/login', { state: { from: pathname + search } })
    else if (!mutation.isPending) mutation.mutate(!saved)
  }
  return { wished, toggle, isPending: mutation.isPending, isError: mutation.isError }
}
