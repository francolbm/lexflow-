'use client'

import { Check, Loader2, FileCheck2, Download, ShieldCheck } from 'lucide-react'
import { CARA_DO_PRODUTO_COPY } from '@/lib/landing-copy'

const S = CARA_DO_PRODUTO_COPY

export default function CaraDoProdutoSection() {
  return (
    <section
      id="cara-do-produto"
      className="py-20 px-4 sm:px-6 lg:px-8"
      style={{ backgroundColor: '#0d1f38' }}
    >
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-6 leading-tight">
            {S.sectionTitle.map((t, i) => (
              <span key={i} style={t.tone === 'gold' ? { color: '#d4af37' } : undefined}>
                {t.text}
              </span>
            ))}
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl mx-auto leading-relaxed">
            {S.sectionSubcopy}
          </p>
        </div>

        {/* Zigzag — 3 blocos */}
        <div className="space-y-20 md:space-y-28">
          {/* Bloco 1 — Mock à esquerda, texto à direita */}
          <ZigzagBlock mock={<MockBriefing />} text={<Prose step={S.step1} align="left" />} reverse={false} />

          {/* Bloco 2 — Texto à esquerda, mock à direita */}
          <ZigzagBlock mock={<MockProducao />} text={<Prose step={S.step2} align="right" />} reverse={true} />

          {/* Bloco 3 — Mock à esquerda, texto à direita */}
          <ZigzagBlock mock={<MockPecaPronta />} text={<Prose step={S.step3} align="left" />} reverse={false} />
        </div>
      </div>
    </section>
  )
}

function ZigzagBlock({
  mock,
  text,
  reverse,
}: {
  mock: React.ReactNode
  text: React.ReactNode
  reverse: boolean
}) {
  return (
    <div className={`grid md:grid-cols-2 gap-10 md:gap-14 items-center ${reverse ? 'md:[&>*:first-child]:order-2' : ''}`}>
      <div className="flex justify-center">{mock}</div>
      <div>{text}</div>
    </div>
  )
}

function Prose({
  step,
  align,
}: {
  step: { label: string; headline: string; body: string }
  align: 'left' | 'right'
}) {
  return (
    <div className={align === 'right' ? 'md:text-right' : ''}>
      <p
        className="text-xs font-semibold uppercase mb-3 tracking-wider"
        style={{ color: '#d4af37', letterSpacing: '0.15em' }}
      >
        {step.label}
      </p>
      <h3 className="text-2xl sm:text-3xl font-bold text-white mb-4 leading-tight">
        {step.headline}
      </h3>
      <p className="text-gray-400 leading-relaxed">{step.body}</p>
    </div>
  )
}

/* ------------------------------ MOCKS -------------------------------- */

function MockFrame({ children, badge }: { children: React.ReactNode; badge?: string }) {
  return (
    <div className="w-full max-w-md">
      {/* "Janela" estilo macOS */}
      <div
        className="rounded-xl overflow-hidden border shadow-2xl"
        style={{
          backgroundColor: '#0a192f',
          borderColor: 'rgba(212,175,55,0.22)',
          boxShadow: '0 25px 60px -15px rgba(212,175,55,0.25), 0 0 0 1px rgba(255,255,255,0.03) inset',
        }}
      >
        {/* Barra superior */}
        <div
          className="flex items-center gap-1.5 px-3 py-2.5 border-b"
          style={{ backgroundColor: '#060f1e', borderColor: 'rgba(255,255,255,0.06)' }}
        >
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: '#ff5f57' }} />
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: '#febc2e' }} />
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: '#28c840' }} />
          {badge && (
            <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#d4af37' }}>
              {badge}
            </span>
          )}
        </div>
        {/* Conteúdo */}
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

function MockBriefing() {
  const m = S.step1.mock
  return (
    <MockFrame badge="Nova demanda">
      <div className="space-y-4">
        <div>
          <p className="text-[10px] uppercase text-gray-500 tracking-wider mb-1.5">Título</p>
          <p className="text-white text-sm font-medium">{m.title}</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Chip label="Área" value={m.area} />
          <Chip label="Tipo" value={m.tipo} />
          <Chip label="Urgência" value={m.urgencia} highlight />
        </div>
        <div>
          <p className="text-[10px] uppercase text-gray-500 tracking-wider mb-1.5">Descreva o caso</p>
          <div
            className="rounded-md p-3 border text-sm text-gray-300 leading-relaxed min-h-[95px]"
            style={{ backgroundColor: '#060f1e', borderColor: 'rgba(255,255,255,0.06)' }}
          >
            {m.descricao}
          </div>
        </div>
        <button
          className="w-full text-sm font-semibold py-2.5 rounded-md transition-opacity hover:opacity-90"
          style={{ backgroundColor: '#d4af37', color: '#0a192f' }}
        >
          {m.ctaLabel}
        </button>
      </div>
    </MockFrame>
  )
}

function Chip({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <p className="text-[9px] uppercase text-gray-600 tracking-wider mb-1">{label}</p>
      <div
        className="rounded px-2 py-1.5 text-xs font-medium border text-center"
        style={{
          backgroundColor: highlight ? 'rgba(212,175,55,0.14)' : '#060f1e',
          borderColor: highlight ? 'rgba(212,175,55,0.5)' : 'rgba(255,255,255,0.06)',
          color: highlight ? '#e8c55a' : '#cbd5e1',
        }}
      >
        {value}
      </div>
    </div>
  )
}

function MockProducao() {
  const m = S.step2.mock
  return (
    <MockFrame badge={m.status}>
      <div className="space-y-5">
        {/* Barra de progresso */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-gray-400">Produção da peça</p>
            <p className="text-sm font-bold" style={{ color: '#d4af37' }}>
              {m.progresso}%
            </p>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#060f1e' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${m.progresso}%`,
                background: 'linear-gradient(90deg, #d4af37 0%, #e8c55a 100%)',
                boxShadow: '0 0 12px rgba(212,175,55,0.5)',
              }}
            />
          </div>
        </div>

        {/* Lista de agentes */}
        <div className="space-y-2.5">
          {m.agentes.map((a, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <div
                className="flex-shrink-0 h-5 w-5 rounded-full flex items-center justify-center mt-0.5"
                style={{
                  backgroundColor: a.done ? 'rgba(74,222,128,0.15)' : 'rgba(212,175,55,0.15)',
                }}
              >
                {a.done ? (
                  <Check className="h-3 w-3" style={{ color: '#4ade80' }} />
                ) : (
                  <Loader2 className="h-3 w-3 animate-spin" style={{ color: '#d4af37' }} />
                )}
              </div>
              <p className={`text-xs leading-relaxed ${a.done ? 'text-gray-300' : 'text-white font-medium'}`}>
                {a.label}
              </p>
            </div>
          ))}
        </div>

        {/* Rodapé */}
        <div
          className="pt-3 border-t text-[11px] text-gray-500"
          style={{ borderColor: 'rgba(255,255,255,0.06)' }}
        >
          <ShieldCheck className="inline h-3 w-3 mr-1" style={{ color: '#d4af37' }} />
          {m.rodape}
        </div>
      </div>
    </MockFrame>
  )
}

function MockPecaPronta() {
  const m = S.step3.mock
  return (
    <MockFrame badge="Pronta">
      <div className="space-y-4">
        {/* "Folha A4" */}
        <div
          className="rounded-md p-4 border relative overflow-hidden"
          style={{
            backgroundColor: '#f4ecd8',
            borderColor: 'rgba(0,0,0,0.1)',
            minHeight: '180px',
          }}
        >
          {/* Cabeçalho do documento */}
          <div className="border-b pb-2 mb-3" style={{ borderColor: 'rgba(10,25,47,0.15)' }}>
            <p className="text-[9px] uppercase tracking-wider" style={{ color: '#0a192f', opacity: 0.6 }}>
              Escritório Advocacia
            </p>
            <p className="text-[10px] font-bold text-center mt-1" style={{ color: '#0a192f' }}>
              {m.tituloDocumento}
            </p>
          </div>
          {/* Corpo */}
          <p className="text-[10px] leading-relaxed" style={{ color: '#0a192f' }}>
            {m.trechoCorpo}
          </p>
          {/* Selo */}
          <div
            className="absolute top-3 right-3 flex items-center gap-1 px-2 py-1 rounded text-[8px] font-semibold uppercase tracking-wider"
            style={{
              backgroundColor: 'rgba(212,175,55,0.18)',
              color: '#8a6d1a',
              border: '1px solid rgba(212,175,55,0.5)',
            }}
          >
            <FileCheck2 className="h-2.5 w-2.5" />
            {m.selo}
          </div>
        </div>

        {/* Botões de ação */}
        <div className="grid grid-cols-3 gap-2">
          {m.botoes.map((b, i) => (
            <button
              key={b}
              className={`text-[11px] py-2 rounded-md border font-medium transition-all ${i === 0 ? '' : 'hover:bg-white/5'}`}
              style={
                i === 0
                  ? { backgroundColor: '#d4af37', color: '#0a192f', border: '1px solid #d4af37' }
                  : { backgroundColor: 'transparent', color: '#cbd5e1', borderColor: 'rgba(255,255,255,0.12)' }
              }
            >
              {i === 0 && <Download className="inline h-3 w-3 mr-1 mb-0.5" />}
              {b}
            </button>
          ))}
        </div>
      </div>
    </MockFrame>
  )
}
