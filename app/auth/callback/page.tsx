'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isSafeRelativePath } from '@/lib/safe-redirect'
import type { EmailOtpType } from '@supabase/supabase-js'

// Callback do Supabase Auth — client-side por necessidade do PKCE flow.
// O code_verifier fica no storage do browser, então a troca por sessão precisa
// rodar aqui (server-side não consegue ler esse storage de forma confiável).
//
// Aceita três entradas:
//  a) ?code=...&next=/alterar-senha            → OAuth/PKCE
//  b) ?token_hash=...&type=recovery&next=...   → email OTP
//  c) #access_token=...&refresh_token=...      → implicit flow legado (hash)
//
// Qualquer falha → /login?error=auth_callback_failed.

function CallbackInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [message, setMessage] = useState('Validando seu acesso…')

  useEffect(() => {
    const supabase = createClient()
    const nextParam = searchParams.get('next') ?? '/'
    const next = isSafeRelativePath(nextParam) ? nextParam : '/'

    async function run() {
      const code = searchParams.get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) {
          router.replace('/login?error=auth_callback_failed')
          return
        }
        router.replace(next)
        return
      }

      const tokenHash = searchParams.get('token_hash')
      const otpType = searchParams.get('type') as EmailOtpType | null
      if (tokenHash && otpType) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType })
        if (error) {
          router.replace('/login?error=auth_callback_failed')
          return
        }
        router.replace(next)
        return
      }

      // Fallback implicit flow (hash): o SDK já lê o hash e seta a sessão no mount.
      // Aguarda até 2s a sessão aparecer; se não, cai pro login.
      const start = Date.now()
      while (Date.now() - start < 2000) {
        const { data: { session } } = await supabase.auth.getSession()
        if (session) {
          router.replace(next)
          return
        }
        await new Promise((r) => setTimeout(r, 100))
      }
      setMessage('Link expirado ou inválido. Redirecionando…')
      router.replace('/login?error=missing_code')
    }

    run()
  }, [router, searchParams])

  return <LoadingScreen message={message} />
}

function LoadingScreen({ message }: { message: string }) {
  return (
    <div
      className="min-h-screen flex items-center justify-center flex-col gap-4"
      style={{ backgroundColor: '#0a192f' }}
    >
      <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#d4af37' }} />
      <p className="text-sm text-gray-400">{message}</p>
    </div>
  )
}

// useSearchParams() precisa de Suspense boundary pra prerender estático do Next 14.
export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Validando seu acesso…" />}>
      <CallbackInner />
    </Suspense>
  )
}
