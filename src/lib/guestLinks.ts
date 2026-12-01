/**
 * Links between guests, seen from one guest.
 *   partner    one row, guest_a < guest_b
 *   parent     a is the parent, b the child
 *   companion  a added b through the link
 */
import type { DbGuestLink } from '@/types/db'

export type LinkKind = 'partner' | 'kid' | 'parent' | 'guest' | 'brought'
export type LinkView = { linkId: string; kind: LinkKind; otherId: string }

export function linksOf(guestId: string, links: DbGuestLink[]): LinkView[] {
  const out: LinkView[] = []
  for (const l of links) {
    if (l.guest_a !== guestId && l.guest_b !== guestId) continue
    const isA = l.guest_a === guestId
    const otherId = isA ? l.guest_b : l.guest_a
    const kind: LinkKind =
      l.relation === 'partner' ? 'partner'
      : l.relation === 'parent' ? (isA ? 'parent' : 'kid')
      : isA ? 'brought' : 'guest'
    out.push({ linkId: l.id, kind, otherId })
  }
  return out
}

/** What a planner picks when linking `this guest` to another one. Returns the stored (a, b, relation). */
export type LinkChoice = 'partner' | 'kidOf' | 'parentOf' | 'guestOf'
export function storedLink(choice: LinkChoice, me: string, other: string): { a: string; b: string; relation: DbGuestLink['relation'] } {
  switch (choice) {
    case 'partner': return { a: me, b: other, relation: 'partner' }
    case 'kidOf': return { a: other, b: me, relation: 'parent' }
    case 'parentOf': return { a: me, b: other, relation: 'parent' }
    case 'guestOf': return { a: other, b: me, relation: 'companion' }
  }
}
