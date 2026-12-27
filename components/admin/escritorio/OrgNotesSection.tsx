'use client'

import { useState } from 'react'
import { Trash2, Loader2, StickyNote } from 'lucide-react'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Button } from '@/components/ui/button'

interface Note {
  id: string
  body: string
  author_name: string
  created_at: string
}

interface Props { orgId: string; initialNotes: Note[]; currentUserId: string }

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// Notas internas por escritório, visíveis só a staff PennaJus. Nunca vazam pro cliente.
export function OrgNotesSection({ orgId, initialNotes }: Props) {
  const confirm = useConfirm()
  const [notes, setNotes] = useState<Note[]>(initialNotes)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const addNote = async () => {
    const text = draft.trim()
    if (!text) { setErro('Escreva algo antes de salvar.'); return }
    if (text.length > 2000) { setErro('Máximo 2000 caracteres.'); return }
    setBusy(true); setErro(null)
    const r = await fetch(`/api/admin/organizations/${orgId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: text }),
    })
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      setErro(body.error ?? 'Falha ao salvar.')
      setBusy(false)
      return
    }
    const note = await r.json() as Note
    setNotes([note, ...notes])
    setDraft(''); setBusy(false)
  }

  const delNote = async (id: string) => {
    const yes = await confirm({
      title: 'Excluir nota?',
      message: 'A nota será removida permanentemente. A exclusão fica no audit log.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!yes) return
    const r = await fetch(`/api/admin/organizations/${orgId}/notes?noteId=${id}`, { method: 'DELETE' })
    if (!r.ok) return
    setNotes(notes.filter(n => n.id !== id))
  }

  return (
    <div className='space-y-4'>
      <div className='flex items-center gap-2'>
        <StickyNote className='h-5 w-5' style={{ color: '#d4af37' }} />
        <h2 className='text-lg font-semibold text-white'>Notas internas do suporte</h2>
      </div>
      <div className='space-y-2'>
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          rows={3} maxLength={2000}
          placeholder='Ex: liguei em 03/01 — Dr. Fulano vai enviar a OAB até sexta'
          className='w-full rounded-md border border-white/10 bg-[#060f1e] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/40'
        />
        <div className='flex items-center justify-between'>
          <span className='text-xs text-gray-500'>{draft.length}/2000 · visível só pra staff PennaJus</span>
          <Button className='bg-yellow-500 text-[#060f1e] hover:bg-yellow-400 font-semibold' onClick={addNote} disabled={busy}>
            {busy ? <Loader2 className='h-4 w-4 animate-spin' /> : 'Salvar nota'}
          </Button>
        </div>
        {erro && <p className='text-sm text-red-400'>{erro}</p>}
      </div>
      <div className='space-y-2'>
        {notes.length === 0 ? (
          <p className='text-sm text-gray-500 py-4 text-center'>Nenhuma nota ainda.</p>
        ) : (
          notes.map(n => (
            <div key={n.id} className='rounded-md border border-white/10 bg-[#060f1e] p-3'>
              <div className='flex items-start justify-between gap-2'>
                <p className='text-sm text-gray-200 whitespace-pre-wrap flex-1'>{n.body}</p>
                <button onClick={() => delNote(n.id)} className='text-gray-500 hover:text-red-400 transition-colors' title='Excluir nota'>
                  <Trash2 className='h-4 w-4' />
                </button>
              </div>
              <p className='text-xs text-gray-500 mt-2'>{n.author_name} · {fmt(n.created_at)}</p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
