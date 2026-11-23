// Cerco jurídico da assinatura (regras v2, seção 4): declaração expressa + validação de OAB + bloqueio do download final.

/** Texto EXATO da declaração (constante e imutável). O servidor grava SEMPRE esta constante,
 *  nunca um texto vindo do navegador. */
export const SIGNATURE_DECLARATION =
  'Declaro que revisei integralmente o conteúdo desta peça, verifiquei citações, jurisprudência e fundamentação, ' +
  'e assumo responsabilidade técnica pelo documento que assino. Entendo que o PennaJus é ferramenta de apoio e que ' +
  'a palavra final é minha, como advogado inscrito na OAB.'

export interface OabValidation { valid: boolean; source: string; validatedAt: string; reason?: string }

/**
 * Validação de OAB. STUB: sempre devolve válido. A integração real (CNA/Infosimples/BrasilAPI)
 * é sessão própria; toda a estrutura (bloqueio, audit_log, oab_validated_at) já depende desta função.
 */
export async function validateOab(_oab: { number?: string | null; uf?: string | null }): Promise<OabValidation> {
  return { valid: true, source: 'stub', validatedAt: new Date().toISOString() }
}
