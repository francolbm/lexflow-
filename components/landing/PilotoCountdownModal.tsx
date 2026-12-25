'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { COUNTDOWN_COPY, PILOTO_TARGET_ISO } from '@/lib/landing-copy'
import { computeCountdown } from '@/lib/countdown'

const COOKIE_NAME = 'pennajus_countdown_dismissed'
const COOKIE_DAYS = 90

function hasCookie(name: string): boolean {
  if (typeof document === 'undefined') return false
  return document.cookie.split('; ').some(c => c.startsWith(`${name}=`))
}

function setCookie(name: string, days: number) {
  if (typeof document === 'undefined') return
  const expires = new Date(Date.now() + days * 86400 * 1000).toUTCString()
  document.cookie = `${name}=1; path=/; expires=${expires}; SameSite=Lax`
}

export function PilotoCountdownModal() {
  const [open, setOpen] = useState(false)
  const [dismiss, setDismiss] = useState(false)
  const [parts, setParts] = useState(() =>
    computeCountdown(new Date(), new Date(PILOTO_TARGET_ISO)),
  )

  useEffect(() => {
    if (hasCookie(COOKIE_NAME)) return
    const timer = setTimeout(() => setOpen(true), 1000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const target = new Date(PILOTO_TARGET_ISO)
    const tick = setInterval(() => {
      setParts(computeCountdown(new Date(), target))
    }, 1000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!open) return
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function handleClose() {
    if (dismiss) setCookie(COOKIE_NAME, COOKIE_DAYS)
    setOpen(false)
  }

  function handleCta() {
    handleClose()
    const target = document.getElementById('planos')
    if (target) target.scrollIntoView({ behavior: 'smooth' })
  }

  if (!open) return null

  const { title, subtitle, finishedTitle, finishedSubtitle, ctaLabel, dismissLabel, labels } =
    COUNTDOWN_COPY
  const blocks: ReadonlyArray<readonly [keyof typeof labels, number]> = [
    ['days', parts.days],
    ['hours', parts.hours],
    ['minutes', parts.minutes],
    ['seconds', parts.seconds],
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="countdown-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={handleClose}
    >
      <div
        className="relative max-w-lg w-full bg-[#0d1f38] border border-[#d4af37]/30 rounded-2xl p-8 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Fechar"
          onClick={handleClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 transition"
        >
          <X className="h-5 w-5" />
        </button>

        <h2
          id="countdown-title"
          className="text-2xl md:text-3xl font-bold text-white text-center mb-2"
        >
          {(parts.finished ? finishedTitle : title).map((tok, i) => (
            <span key={i} style={tok.tone === 'gold' ? { color: '#d4af37' } : undefined}>
              {tok.text}
            </span>
          ))}
        </h2>
        <p className="text-sm text-slate-400 text-center mb-6">
          {parts.finished ? finishedSubtitle : subtitle}
        </p>

        {!parts.finished && (
          <div className="grid grid-cols-4 gap-3 mb-8" aria-live="polite">
            {blocks.map(([key, value]) => (
              <div
                key={key}
                className="bg-[#112240] rounded-xl p-3 text-center border border-white/5"
              >
                <div className="text-3xl md:text-4xl font-bold text-[#d4af37] tabular-nums">
                  {String(value).padStart(2, '0')}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">
                  {labels[key]}
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleCta}
          className="w-full bg-[#d4af37] hover:bg-[#c9a233] text-[#0a192f] font-semibold py-3 rounded-lg transition"
        >
          {ctaLabel}
        </button>

        <label className="flex items-center justify-center gap-2 mt-4 text-xs text-slate-400 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={dismiss}
            onChange={e => setDismiss(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-500 bg-transparent accent-[#d4af37] cursor-pointer"
          />
          {dismissLabel}
        </label>
      </div>
    </div>
  )
}
