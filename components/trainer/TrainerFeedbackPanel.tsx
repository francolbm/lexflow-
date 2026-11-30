'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { TRAINING_VERDICTS, type TrainingVerdict } from '@/lib/trainer'
import { Check, AlertTriangle, X } from 'lucide-react'

const GOLD = '#d4af37'
const NAVY_CARD = '#0d1f38'

interface Props {
  demandId: string
  delivery: { id: string; version_no: number }
}

// Cada veredito carrega um peso emocional distinto, não uma opção neutra.
// Cores escolhidas: verde discreto pro OK, dourado (a cor da marca) pro caminho mais frequente (ajuste),
// vermelho sóbrio pro raro mas decisivo (rejeição).
const VERDICT_META: Record<TrainingVerdict, { label: string; color: string; Icon: typeof Check }> = {
  approved:          { label: 'Aprovado',      color: '#22c55e', Icon: Check },
  needs_adjustment:  { label: 'Ajustar',       color: GOLD,      Icon: AlertTriangle },
  rejected:          { label: 'Rejeitar',      color: '#ef4444', Icon: X },
}

export function TrainerFeedbackPanel({ demandId, delivery }: Props) {
  const [verdict, setVerdict] = useState<TrainingVerdict>('needs_adjustment')
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSaved(false)
    if (!text.trim()) { setError('Escreva o parecer antes de registrar.'); return }
    setSubmitting(true)
    try {
      const res = await fetch('/api/trainer/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          demand_id: demandId,
          delivery_id: delivery.id,
          verdict,
          feedback_text: text.trim(),
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || `Erro ${res.status}`)
        return
      }
      setSaved(true)
      setText('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      className="rounded-2xl overflow-hidden"
      style={{ backgroundColor: NAVY_CARD, border: `1px solid ${GOLD}1a` }}
    >
      <header className="px-6 pt-6 pb-4 border-b" style={{ borderColor: '#ffffff0d' }}>
        <div className="flex items-baseline gap-3 flex-wrap">
          <h2 className="text-white text-lg font-semibold tracking-tight">
            Parecer do Jurista Treinador
          </h2>
          <span className="text-sm text-gray-500 font-mono">v{delivery.version_no}</span>
        </div>
        <p className="text-gray-400 text-sm mt-1 max-w-xl leading-relaxed">
          O que você escrever vira critério pra IA na próxima peça desta área. Seja específico.
        </p>
      </header>

      <form onSubmit={onSubmit} className="px-6 py-6 space-y-6">
        {/* Segmented control de veredito — pills com peso emocional próprio */}
        <div>
          <Label className="text-xs uppercase tracking-wider text-gray-500 mb-3 block">
            Veredito
          </Label>
          <div
            className="flex gap-1.5 p-1 rounded-xl"
            role="radiogroup"
            aria-label="Veredito"
            style={{ backgroundColor: '#ffffff08', border: '1px solid #ffffff10' }}
          >
            {TRAINING_VERDICTS.map((v) => {
              const meta = VERDICT_META[v]
              const active = verdict === v
              const Icon = meta.Icon
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={meta.label}
                  onClick={() => { setVerdict(v); setSaved(false) }}
                  disabled={submitting}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={active ? {
                    backgroundColor: `${meta.color}1f`,
                    color: meta.color,
                    boxShadow: `inset 0 0 0 1px ${meta.color}66`,
                  } : {
                    color: '#9aa5b1',
                    backgroundColor: 'transparent',
                  }}
                >
                  <Icon className="h-4 w-4" />
                  {meta.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Parecer — textarea */}
        <div>
          <Label htmlFor="trainer-parecer" className="text-xs uppercase tracking-wider text-gray-500 mb-2 block">
            Parecer
          </Label>
          <Textarea
            id="trainer-parecer"
            value={text}
            onChange={(e) => { setText(e.target.value); setSaved(false) }}
            rows={5}
            disabled={submitting}
            placeholder="Fundamentação, estilo, hermenêutica. O que a IA deveria ter feito e não fez — ou fez bem e precisa repetir."
            className="bg-white/5 border-white/15 text-white placeholder:text-gray-600 resize-none"
          />
        </div>

        {/* Feedback */}
        {error && (
          <div className="text-sm text-red-300 px-3 py-2 rounded-md" style={{ backgroundColor: '#ef44441a', border: '1px solid #ef444433' }}>
            {error}
          </div>
        )}
        {saved && (
          <div className="text-sm px-3 py-2 rounded-md" style={{ color: GOLD, backgroundColor: `${GOLD}14`, border: `1px solid ${GOLD}33` }}>
            Parecer registrado. A IA vai levar em conta na próxima peça.
          </div>
        )}

        {/* Ação */}
        <div className="flex items-center justify-between gap-4 pt-1">
          <p className="text-gray-500 text-xs leading-relaxed max-w-md">
            Fica permanente no histórico — pareceres não se editam nem apagam.
          </p>
          <Button
            type="submit"
            disabled={submitting}
            className="text-black hover:brightness-110 font-medium px-5"
            style={{ backgroundColor: GOLD }}
          >
            {submitting ? 'Registrando...' : 'Registrar parecer'}
          </Button>
        </div>
      </form>
    </section>
  )
}
