import { useTranslations } from 'next-intl'
import type { PlannerRole } from '@/lib/supabase/plannerContext'

/** A round badge with the person's initials. */
export function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?'
  return <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-medium text-brand-800">{initials}</span>
}

export function RoleBadge({ role }: { role: PlannerRole }) {
  const tRoles = useTranslations('Roles')
  const style = role === 'manager' ? 'bg-brand-600 text-white' : role === 'lead' ? 'bg-brand-50 text-brand-800' : 'bg-gray-100 text-gray-600'
  return <span className={`rounded-full px-2.5 py-0.5 text-xs ${style}`}>{tRoles(role)}</span>
}
