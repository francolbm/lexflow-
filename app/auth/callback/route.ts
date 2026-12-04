import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Rota de callback do Supabase Auth (PKCE).
// Recebe ?code=... do email de confirmação ou reset, troca por sessão
// (grava cookies), e redireciona para o ?next= pedido (só caminhos relativos).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const nextParam = searchParams.get('next') ?? '/'
  const next = isSafeRelativePath(nextParam) ? nextParam : '/'

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`)
  }

  const supabase = createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`)
  }

  return NextResponse.redirect(`${origin}${next}`)
}

// Só permite caminhos relativos iniciados por "/" e que NÃO sejam
// protocol-relative ("//site-externo.com") — defense in depth contra open redirect.
function isSafeRelativePath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//')
}
