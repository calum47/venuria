'use client'

import { useEffect, useRef, useState } from 'react'
import { PHONE_MAX_WIDTH, coverLayout, coverTransform, isDefaultView, type CoverView } from '@/lib/coverFrame'

export type CoverMetrics = { W: number; H: number; iw: number; ih: number }

/**
 * The cover photo, framed by `view`. Fills its (positioned) parent. With the default view it is a plain
 * object-cover image, exactly as before; otherwise it is placed with the maths in lib/coverFrame.
 */
export default function CoverImage({ url, view, mobileView = null, forcePhone, onMetrics }: { url: string; view: CoverView; mobileView?: CoverView | null; /** Editor preview: true/false picks the framing; undefined = follow the screen width. */ forcePhone?: boolean; onMetrics?: (m: CoverMetrics) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const [frame, setFrame] = useState<{ W: number; H: number } | null>(null)
  const [nat, setNat] = useState<{ iw: number; ih: number } | null>(null)
  const [narrow, setNarrow] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${PHONE_MAX_WIDTH}px)`)
    const read = () => setNarrow(mq.matches)
    read()
    mq.addEventListener('change', read)
    return () => mq.removeEventListener('change', read)
  }, [])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setFrame({ W: el.clientWidth, H: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const i = img.current
    if (i?.complete && i.naturalWidth) setNat({ iw: i.naturalWidth, ih: i.naturalHeight })
  }, [url])

  useEffect(() => {
    if (frame && nat) onMetrics?.({ ...frame, ...nat })
  }, [frame, nat, onMetrics])

  const phone = forcePhone ?? narrow
  const view_ = phone && mobileView ? mobileView : view
  const ready = !!frame && !!nat && frame.W > 0 && frame.H > 0
  const framed = ready && !isDefaultView(view_)
  const layout = framed ? coverLayout(frame.W, frame.H, nat.iw, nat.ih, view_) : null

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
      <img
        ref={img}
        src={url}
        alt=""
        draggable={false}
        onLoad={(e) => setNat({ iw: e.currentTarget.naturalWidth, ih: e.currentTarget.naturalHeight })}
        className={layout ? 'absolute left-1/2 top-1/2 max-w-none select-none' : 'h-full w-full select-none object-cover'}
        style={layout ? { width: layout.w, height: layout.h, transform: coverTransform(layout, view_.rotation) } : undefined}
      />
    </div>
  )
}
