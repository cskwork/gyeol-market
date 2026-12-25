import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { getAccessToken } from '@/lib/api'

/** Pages below need a member; visitors sign in first and come back to the same address. */
export default function RequireMember() {
  const { pathname, search } = useLocation()
  if (!getAccessToken()) return <Navigate to="/login" state={{ from: pathname + search }} replace />
  return <Outlet />
}
