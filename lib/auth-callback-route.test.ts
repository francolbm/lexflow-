import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  exchangeResult: { error: null } as { error: { message: string } | null },
  exchangedCode: null as string | null,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        h.exchangedCode = code
        return { error: h.exchangeResult.error }
      },
    },
  }),
}))
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }))

import { GET } from '@/app/auth/callback/route'

const req = (url: string) => new NextRequest(url)

beforeEach(() => {
  h.exchangeResult = { error: null }
  h.exchangedCode = null
})

describe('GET /auth/callback', () => {
  it('code válido + next relativo → troca por sessão e redireciona pro next', async () => {
    const res = await GET(req('https://pennajus.com/auth/callback?code=abc123&next=/alterar-senha'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/alterar-senha')
    expect(h.exchangedCode).toBe('abc123')
  })

  it('code válido sem next → redireciona pra raiz', async () => {
    const res = await GET(req('https://pennajus.com/auth/callback?code=abc123'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/')
    expect(h.exchangedCode).toBe('abc123')
  })

  it('sem code → /login?error=missing_code (não chama exchange)', async () => {
    const res = await GET(req('https://pennajus.com/auth/callback'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/login?error=missing_code')
    expect(h.exchangedCode).toBeNull()
  })

  it('code inválido/expirado → /login?error=auth_callback_failed', async () => {
    h.exchangeResult = { error: { message: 'invalid grant' } }
    const res = await GET(req('https://pennajus.com/auth/callback?code=bad&next=/alterar-senha'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/login?error=auth_callback_failed')
  })

  it('next com URL externa http → ignora next e vai pra raiz', async () => {
    const res = await GET(req('https://pennajus.com/auth/callback?code=abc&next=https://evil.com'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/')
  })

  it('next protocol-relative (//evil.com) → ignora next e vai pra raiz', async () => {
    const res = await GET(req('https://pennajus.com/auth/callback?code=abc&next=//evil.com'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/')
  })

  it('next vazio → vai pra raiz', async () => {
    const res = await GET(req('https://pennajus.com/auth/callback?code=abc&next='))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://pennajus.com/')
  })
})
