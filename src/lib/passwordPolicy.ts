/**
 * Password rules for every login: 8+ characters with an upper-case letter, a number and a special character.
 * The special set matches Supabase Auth's, so the two never disagree. These checks give friendly messages;
 * the real guarantee is Supabase's own password setting. Safe on client and server.
 */
import type { Tr } from '@/i18n/types'

export const PASSWORD_MIN_LENGTH = 8

const SPECIAL = /[!@#$%^&*()_+\-=[\]{};':"\\|<>?,./`~]/

/** A message saying what is missing, or null if acceptable. `t` is the "Password" translator. */
export function passwordProblem(password: string, t: Tr): string | null {
  const missing: string[] = []
  if (password.length < PASSWORD_MIN_LENGTH) missing.push(t('minLength', { n: PASSWORD_MIN_LENGTH }))
  if (!/\p{Lu}/u.test(password)) missing.push(t('upper'))
  if (!/\d/.test(password)) missing.push(t('digit'))
  if (!SPECIAL.test(password)) missing.push(t('special'))
  if (missing.length === 0) return null
  return t('problem', { list: missing.join(', ') })
}

/** Each rule on its own, for a live checklist under a new-password field. Same rules as passwordProblem. */
export function passwordChecks(password: string): { length: boolean; upper: boolean; digit: boolean; special: boolean } {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH,
    upper: /\p{Lu}/u.test(password),
    digit: /\d/.test(password),
    special: SPECIAL.test(password),
  }
}
