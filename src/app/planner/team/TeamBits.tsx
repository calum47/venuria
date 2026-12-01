import { useTranslations } from 'next-intl'
import type { PlannerRole } from '@/lib/supabase/plannerContext'

/** A round badge with the person's initials; the manager's is filled. */
export function Avatar({ name, role }: { name: string; role?: PlannerRole }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?'
  const tone = role === 'manager' ? 'bg-brand-600 text-white' : role === 'lead' ? 'bg-brand-100 text-brand-800' : 'bg-gray-100 text-gray-600'
  return <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${tone}`}>{initials}</span>
}

export function RoleBadge({ role }: { role: PlannerRole }) {
  const tRoles = useTranslations('Roles')
  const style = role === 'manager' ? 'bg-brand-600 text-white' : role === 'lead' ? 'bg-brand-50 text-brand-800' : 'bg-gray-100 text-gray-600'
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}>{tRoles(role)}</span>
}

export const teamCard = 'rounded-2xl border border-gray-200 bg-white shadow-sm'
export const teamField = 'w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-gray-50 disabled:text-gray-500'
export const teamPrimary = 'rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40'
