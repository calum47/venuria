/**
 * Links between guests (migration 069), seen from one guest. Pure helpers, so the wording rules can be
 * tested without React.
 *
 *   partner    stored once (guest_a < guest_b); each of the two sees "Partner of the other"
 *   parent     guest_a is the parent, guest_b the child: a sees "Parent of b", b sees "Kid of a"
 *   companion  guest_a added guest_b through the link: a sees "Brought b", b sees "Guest of a"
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
