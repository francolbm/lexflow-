'use client'

import { useState } from 'react'
import { Megaphone, Loader2, Archive, Eye, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useConfirm } from '@/components/ui/ConfirmDialog'

type AudienceType = 'all' | 'organizations' | 'users'

export interface NoticeRow {
  id: string
  title: string
  body: string
  audience_type: AudienceType
  active: boolean
  created_at: string
  archived_at: string | null
  reads_count: number
  targets_count: number
}

const audienceLabel: Record<AudienceType, string> = {
  all: 'Todos os usuários',
  organizations: 'Escritórios específicos',
  users: 'Usuários específicos',
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function NoticesAdminPanel({ initialRows }: { initialRows: NoticeRow[] }) {
  const confirm = useConfirm()
  const [rows, setRows] = useState<NoticeRow[]>(initialRows)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState<AudienceType>('all')
  const [targetsText, setTargetsText] = useState('')
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [notFound, setNotFound] = useState<string[]>([])

  const parseTargets = () => targetsText.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean)

  const submit = async () => {
    setErro(null); setNotFound([])
    if (!title.trim()) { setErro('Título obrigatório.'); return }
    if (!body.trim())  { setErro('Corpo obrigatório.'); return }
    const targets = audience === 'all' ? [] : parseTargets()
    if (audience !== 'all' && targets.length === 0) { setErro(`Informe pelo menos ${audience === 'organizations' ? 'um CNPJ' : 'um e-mail'}.`); return }
    setBusy(true)
    const r = await fetch('/api/admin/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title.trim(), body: body.trim(), audience_type: audience, targets }),
    })
    const payload = await r.json().catch(() => ({})) as { error?: string; notFound?: string[]; id?: string }
    if (!r.ok) {
      setErro(payload.error ?? 'Falha ao criar aviso.')
      if (payload.notFound) setNotFound(payload.notFound)
      setBusy(false)
      return
    }
    setBusy(false); setShowForm(false); setTitle(''); setBody(''); setAudience('all'); setTargetsText('')
    window.location.reload()
  }

  const archive = async (row: NoticeRow) => {
    const yes = await confirm({
      title: row.active ? `Arquivar aviso?` : `Reativar aviso?`,
      message: row.active
        ? 'O popup deixa de aparecer para novos usuários. Quem já viu continua vendo como lido.'
        : 'O popup volta a aparecer para quem ainda não marcou como lido.',
      confirmLabel: row.active ? 'Arquivar' : 'Reativar',
      tone: row.active ? 'danger' : 'success',
    })
    if (!yes) return
    const r = await fetch('/api/admin/notices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: row.id, active: !row.active }),
    })
    if (!r.ok) return
    setRows(rows.map(n => n.id === row.id ? { ...n, active: !n.active } : n))
  }

  return (
    <div className='space-y-5'>
      <div className='flex items-center justify-between'>
        <p className='text-sm text-gray-400'>{rows.length} aviso{rows.length !== 1 ? 's' : ''}</p>
        <Button className='bg-yellow-500 text-[#060f1e] hover:bg-yellow-400 font-semibold' onClick={() => setShowForm(s => !s)}>
          <Plus className='h-4 w-4 mr-1.5' /> {showForm ? 'Fechar' : 'Novo aviso'}
        </Button>
      </div>

      {showForm && (
        <div className='rounded-md border border-white/10 bg-[#060f1e] p-4 space-y-3'>
          <div>
            <label className='text-xs text-gray-400 font-medium'>Título</label>
            <input
              type='text' value={title} onChange={e => setTitle(e.target.value)} maxLength={200}
              className='mt-1 w-full rounded-md border border-white/10 bg-[#0d1f38] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/40'
              placeholder='Ex: Manutenção programada no sábado'
            />
          </div>
          <div>
            <label className='text-xs text-gray-400 font-medium'>Mensagem</label>
            <textarea
              value={body} onChange={e => setBody(e.target.value)} rows={5} maxLength={4000}
              className='mt-1 w-full rounded-md border border-white/10 bg-[#0d1f38] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/40'
              placeholder='Texto que aparece no popup. Quebras de linha são preservadas.'
            />
            <p className='text-xs text-gray-500 mt-1'>{body.length}/4000</p>
          </div>
          <div>
            <label className='text-xs text-gray-400 font-medium'>Audiência</label>
            <div className='mt-1 flex flex-wrap gap-2'>
              {(['all', 'organizations', 'users'] as AudienceType[]).map(a => (
                <button key={a}
                  type='button'
                  onClick={() => setAudience(a)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${audience === a ? 'border-yellow-500/60 text-yellow-300 bg-yellow-500/10' : 'border-white/10 text-gray-400 hover:text-white'}`}
                >
                  {audienceLabel[a]}
                </button>
              ))}
            </div>
          </div>
          {audience !== 'all' && (
            <div>
              <label className='text-xs text-gray-400 font-medium'>
                {audience === 'organizations' ? 'CNPJs (um por linha, ponto e vírgula ou vírgula)' : 'E-mails (um por linha, ponto e vírgula ou vírgula)'}
              </label>
              <textarea
                value={targetsText} onChange={e => setTargetsText(e.target.value)} rows={4}
                className='mt-1 w-full rounded-md border border-white/10 bg-[#0d1f38] px-3 py-2 text-sm font-mono text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/40'
                placeholder={audience === 'organizations' ? '12.345.678/0001-90\n98.765.432/0001-10' : 'advogado@escritorio.com\nadm@outra.com'}
              />
            </div>
          )}
          {erro && <p className='text-sm text-red-400'>{erro}</p>}
          {notFound.length > 0 && (
            <div className='rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300'>
              <p className='font-semibold mb-1'>Não encontrados:</p>
              <ul className='font-mono space-y-0.5'>{notFound.map(n => <li key={n}>{n}</li>)}</ul>
            </div>
          )}
          <div className='flex justify-end gap-2'>
            <Button variant='outline' className='bg-transparent border-white/25 text-white hover:bg-white/10 hover:text-white' onClick={() => setShowForm(false)} disabled={busy}>Cancelar</Button>
            <Button className='bg-yellow-500 text-[#060f1e] hover:bg-yellow-400 font-semibold' onClick={submit} disabled={busy}>
              {busy ? <Loader2 className='h-4 w-4 animate-spin' /> : 'Publicar aviso'}
            </Button>
          </div>
        </div>
      )}

      <div className='space-y-2'>
        {rows.length === 0 ? (
          <div className='text-center py-10'>
            <Megaphone className='h-10 w-10 text-gray-700 mx-auto mb-3' />
            <p className='text-sm text-gray-500'>Nenhum aviso publicado ainda.</p>
          </div>
        ) : rows.map(r => (
          <div key={r.id} className='rounded-md border border-white/10 bg-[#060f1e] p-4'>
            <div className='flex items-start justify-between gap-3'>
              <div className='flex-1 min-w-0'>
                <div className='flex items-center gap-2 mb-1 flex-wrap'>
                  <h3 className='text-sm font-semibold text-white'>{r.title}</h3>
                  {r.active
                    ? <Badge className='bg-green-500/20 text-green-300 text-xs border-0'>Ativo</Badge>
                    : <Badge className='bg-gray-500/20 text-gray-400 text-xs border-0'>Arquivado</Badge>}
                  <Badge className='bg-blue-500/20 text-blue-300 text-xs border-0'>{audienceLabel[r.audience_type]}{r.targets_count > 0 ? ` (${r.targets_count})` : ''}</Badge>
                </div>
                <p className='text-xs text-gray-400 whitespace-pre-wrap line-clamp-3'>{r.body}</p>
                <p className='text-xs text-gray-600 mt-2 flex items-center gap-3'>
                  <span>Criado em {fmt(r.created_at)}</span>
                  <span className='flex items-center gap-1'><Eye className='h-3 w-3' /> {r.reads_count} leitura{r.reads_count !== 1 ? 's' : ''}</span>
                </p>
              </div>
              <Button variant='outline' size='sm' className={`bg-transparent text-xs ${r.active ? 'border-red-500/40 text-red-300 hover:bg-red-500/10' : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'}`} onClick={() => archive(r)}>
                <Archive className='h-3.5 w-3.5 mr-1' /> {r.active ? 'Arquivar' : 'Reativar'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
