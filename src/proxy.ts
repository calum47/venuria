import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { resolveUserRoles, resolveUserRole, type AuthRole } from '@/lib/supabase/role'

// Route prefix → the role(s) allowed to access it.
const PROTECTED_PREFIXES: Record<string, AuthRole[]> = {
  '/admin': ['admin'],
  '/venue': ['venue'],
  '/rental': ['rental'],
  '/planner': ['planner'],
  // The couple's own area (migration 078): their one project, nothing else.
  '/client': ['client'],
  // Planners build the layout; a vendor added to a project may look at its 2D map there, read-only (migration 048).
  '/editor': ['planner', 'rental'],
}

export async function proxy(request: NextRequest) {
  const { supabaseResponse, supabase, user } = await updateSession(request)
  const path = request.nextUrl.pathname

  // Already signed in: skip the sign-in screen and open the account's own area ("remember me" would otherwise look
  // broken, since the root and /login always showed the form). The unauthorized/redirectTo cases keep the form.
  if (path === '/' || path === '/login') {
    if (!user || request.nextUrl.searchParams.get('error')) return supabaseResponse
    const { role, redirectPath } = await resolveUserRole(supabase, user.id)
    if (!role) return supabaseResponse
    const redirectTo = request.nextUrl.searchParams.get('redirectTo')
    const safe = redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//') && !/^\/(login)?(\?|$)/.test(redirectTo)
    const target = safe ? redirectTo : redirectPath
    const url = request.nextUrl.clone()
    url.pathname = target.split('?')[0]
    url.search = target.includes('?') ? target.slice(target.indexOf('?')) : ''
    const redirect = NextResponse.redirect(url)
    // Carry over any refreshed auth cookies from updateSession.
    supabaseResponse.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }

  const matchedPrefix = Object.keys(PROTECTED_PREFIXES).find((prefix) =>
    path.startsWith(prefix),
  )
  if (!matchedPrefix) return supabaseResponse

  if (!user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('redirectTo', path)
    return NextResponse.redirect(url)
  }

  const allowedRoles = PROTECTED_PREFIXES[matchedPrefix]
  // Someone can hold several roles (a planner who is also a Vendor): any one of them is enough.
  const roles = await resolveUserRoles(supabase, user.id)

  // A vendor may open the 2D map under /editor but not the planner's Summary (stock, shortfalls, PDF export).
  const plannerOnly = /^\/editor\/[^/]+\/summary/.test(path) && !roles.some((r) => r === 'planner')

  if (plannerOnly || !roles.some((r) => allowedRoles.includes(r))) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('error', 'unauthorized')
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/', '/login', '/admin/:path*', '/venue/:path*', '/rental/:path*', '/planner/:path*', '/client/:path*', '/editor/:path*'],
}
