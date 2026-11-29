'use client'

import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'

// A small hand-picked set for event stock: no ZWJ sequences or very new emoji, so every computer draws them.
const GROUPS: { key: 'emojiGroupWedding' | 'emojiGroupThings' | 'emojiGroupFood' | 'emojiGroupSymbols'; emoji: string[] }[] = [
  { key: 'emojiGroupWedding', emoji: ['💍', '💒', '👰', '🤵', '💐', '🌹', '🌸', '🌺', '🌷', '🌻', '🌿', '🍃', '🕯️', '✨', '🎀', '🎊', '🎉', '🎈', '🥂', '🍾', '🕊️', '🦋'] },
  { key: 'emojiGroupThings', emoji: ['🕶️', '👓', '🎁', '🛍️', '📦', '🧺', '🖼️', '🏺', '🔔', '🕰️', '💡', '🔦', '🧵', '📜', '✉️', '💌', '🏷️', '🔖', '📌', '✂️', '🧴', '🧼', '💄', '👑', '💎', '👠', '🎩', '🧣', '🧤', '👒', '📸', '🎤', '🎶', '🎵'] },
  { key: 'emojiGroupFood', emoji: ['🍰', '🧁', '🎂', '🍷', '🍸', '🍹', '🍺', '☕', '🍫', '🍬', '🍭', '🍪', '🍩', '🍯', '🥖', '🧀', '🍓', '🍒', '🍋'] },
  { key: 'emojiGroupSymbols', emoji: ['❤️', '💜', '🤍', '💛', '⭐', '🌟', '🌙', '☀️', '🌈', '🌴'] },
]

/** A small popup of emoji. Closes on pick, Escape or a click outside it. */
export default function EmojiPicker({ onPick, onClose }: { onPick: (e: string) => void; onClose: () => void }) {
  const t = useTranslations('Stock')
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const down = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true) }
  }, [onClose])

  return (
    <div ref={box} role="dialog" aria-label={t('emojiPick')} className="absolute left-0 top-full z-10 mt-1 max-h-60 w-72 space-y-2 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-3 shadow-lg">
      {GROUPS.map((g) => (
        <div key={g.key}>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t(g.key)}</p>
          <div className="flex flex-wrap gap-0.5">
            {g.emoji.map((e) => (
              <button key={e} type="button" onClick={() => { onPick(e); onClose() }} className="flex h-8 w-8 items-center justify-center rounded-lg text-xl hover:bg-gray-100">{e}</button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
