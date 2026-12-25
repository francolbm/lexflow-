import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import CallbackClient from './CallbackClient'

// Server component wrapper — mantém o useSearchParams dentro de um limite de
// Suspense, obrigatório no Next 14 pra páginas que leem query params em client.

export const dynamic = 'force-dynamic'

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <CallbackClient />
    </Suspense>
  )
}

function LoadingFallback() {
  return (
    <div
      className="min-h-screen flex items-center justify-center flex-col gap-4"
      style={{ backgroundColor: '#0a192f' }}
    >
      <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#d4af37' }} />
      <p className="text-sm text-gray-400">Validando seu acesso…</p>
    </div>
  )
}
