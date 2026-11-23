// Modo Suporte: a tela admin é só leitura; para intervir (bug do cliente, suporte, debug) o super-admin liga o modo
// informando o MOTIVO. O estado vive num cookie httpOnly assinado (HMAC), expira em 1 h e carrega o motivo,
// que vai para o audit_log de cada intervenção. Sem tabela nova (sem migration).
import { createHmac, timingSafeEqual } from 'crypto'

export const SUPPORT_COOKIE = 'pj_support'
export const SUPPORT_TTL_SECONDS = 60 * 60

export interface SupportSession { userId: string; reason: string; exp: number }

function secret(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev-only-secret'
}
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

export function createSupportToken(userId: string, reason: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ userId, reason, exp: now + SUPPORT_TTL_SECONDS * 1000 })).toString('base64url')
  return `${body}.${sign(body)}`
}

/** Devolve a sessão se o token é autêntico, pertence a `userId` e não expirou; senão null. */
export function verifySupportToken(token: string | undefined | null, userId: string, now = Date.now()): SupportSession | null {
  if (!token) return null
  const [body, mac] = token.split('.')
  if (!body || !mac) return null
  const expected = sign(body)
  const a = Buffer.from(mac), b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SupportSession
    if (s.userId !== userId || typeof s.reason !== 'string' || !s.reason.trim() || s.exp <= now) return null
    return s
  } catch { return null }
}
