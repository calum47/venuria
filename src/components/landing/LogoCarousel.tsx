import Image from 'next/image'

/**
 * "Used by" strip: logos slide slowly from right to left, pause on hover, and stand still for people who ask
 * their system for reduced motion. Add a logo by dropping the file in public/landing/logos/ and listing it here
 * with the permission of the company it belongs to. Entries with no `src` render a neutral placeholder.
 */
export type LogoItem = { name: string; src?: string; kind: 'planner' | 'vendor' }

function Item({ item, placeholder }: { item: LogoItem; placeholder: string }) {
  return (
    <li className="flex h-14 w-44 shrink-0 items-center justify-center px-4">
      {item.src ? (
        <Image src={item.src} alt={item.name} width={140} height={48} className="max-h-10 w-auto object-contain opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0" />
      ) : (
        <span className="flex h-10 w-full items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">{placeholder}</span>
      )}
    </li>
  )
}

export function LogoCarousel({ items, placeholders }: { items: LogoItem[]; placeholders: Record<LogoItem['kind'], string> }) {
  return (
    <div className="logo-marquee relative overflow-hidden" style={{ maskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)' }}>
      <style>{`
        .logo-marquee-track{display:flex;width:max-content;animation:venuria-marquee 45s linear infinite}
        .logo-marquee:hover .logo-marquee-track{animation-play-state:paused}
        @keyframes venuria-marquee{to{transform:translateX(-50%)}}
        @media (prefers-reduced-motion: reduce){.logo-marquee-track{animation:none}}
      `}</style>
      <div className="logo-marquee-track">
        <ul className="flex shrink-0">
          {items.map((it, i) => <Item key={i} item={it} placeholder={placeholders[it.kind]} />)}
        </ul>
        {/* Second copy makes the loop seamless; hidden from screen readers */}
        <ul className="flex shrink-0" aria-hidden="true">
          {items.map((it, i) => <Item key={i} item={it} placeholder={placeholders[it.kind]} />)}
        </ul>
      </div>
    </div>
  )
}
