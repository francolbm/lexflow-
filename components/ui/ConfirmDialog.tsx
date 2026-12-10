'use client'

// Confirm dialog padrão PennaJus — substitui window.confirm() nativo em todo o projeto.
// Regra Franco 10/12/2026: nunca usar o popup do browser, sempre cardzinho com OK + Cancelar.
// Dois modos: imperativo (useConfirm hook, pra onClick simples) e componente controlado.

import { createContext, useCallback, useContext, useRef, useState, useEffect } from 'react'

export type ConfirmTone = 'default' | 'danger' | 'success'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: ConfirmTone
}

interface DialogState extends ConfirmOptions { open: boolean }

interface ConfirmContextValue { ask: (opts: ConfirmOptions) => Promise<boolean> }

const ConfirmContext = createContext<ConfirmContextValue | null>(null)

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DialogState>({ open: false, title: '' })
  const resolverRef = useRef<((v: boolean) => void) | null>(null)

  const ask = useCallback((opts: ConfirmOptions) => {
    setState({ ...opts, open: true })
    return new Promise<boolean>((resolve) => { resolverRef.current = resolve })
  }, [])

  const close = (ans: boolean) => {
    setState((s) => ({ ...s, open: false }))
    resolverRef.current?.(ans)
    resolverRef.current = null
  }

  // ESC = cancelar
  useEffect(() => {
    if (!state.open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.open])

  const tone = state.tone ?? 'default'
  const confirmStyle =
    tone === 'danger'  ? { backgroundColor: '#dc2626', color: '#fff' } :
    tone === 'success' ? { backgroundColor: '#059669', color: '#fff' } :
                         { backgroundColor: '#d4af37', color: '#060f1e' }

  return (
    <ConfirmContext.Provider value={{ ask }}>
      {children}
      {state.open && (
        <div className='fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4' role='dialog' aria-modal='true' aria-labelledby='confirm-title'>
          <div className='w-full max-w-sm rounded-lg border border-white/10 shadow-2xl' style={{ backgroundColor: '#112240' }}>
            <div className='px-5 py-4'>
              <h2 id='confirm-title' className='text-base font-semibold text-white'>{state.title}</h2>
              {state.message && <p className='mt-2 text-sm text-gray-300 whitespace-pre-line'>{state.message}</p>}
            </div>
            <div className='flex justify-end gap-3 border-t border-white/10 px-5 py-3'>
              <button type='button' onClick={() => close(false)} className='rounded-md border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/5'>
                {state.cancelLabel ?? 'Cancelar'}
              </button>
              <button type='button' onClick={() => close(true)} className='rounded-md px-4 py-2 text-sm font-medium' style={confirmStyle}>
                {state.confirmLabel ?? 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): (opts: ConfirmOptions) => Promise<boolean> {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm precisa de <ConfirmProvider> acima na árvore (geralmente no layout).')
  return ctx.ask
}
