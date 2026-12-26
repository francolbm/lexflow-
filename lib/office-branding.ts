import type { SupabaseClient } from '@supabase/supabase-js'
import { LOGO_BUCKET } from '@/lib/logo'

// Branding do escritório pro cabeçalho/rodapé de documentos gerados (DOCX hoje,
// amanhã também PDF). Campos todos opcionais — faltando algum, o renderizador
// simplesmente omite.

export interface OfficeBranding {
  displayName: string                  // nome_fantasia_pdf || name
  phone: string | null
  primaryColorHex: string | null       // ex: "#d4af37" — pode estar null
  logo: { buffer: Buffer; mime: string } | null
  endereco: {
    logradouro: string | null
    numero: string | null
    complemento: string | null
    bairro: string | null
    cidade: string | null
    estado: string | null
    cep: string | null
    cnpj: string | null
  } | null
  owner: {
    fullName: string | null
    oabNumber: string | null
    oabUf: string | null
  } | null
}

// Só para a rota do DOCX — usa a service key (já ocorreu check de autorização antes).
export async function loadOfficeBranding(service: SupabaseClient, orgId: string): Promise<OfficeBranding | null> {
  const [{ data: org }, { data: end }] = await Promise.all([
    service.from('organizations').select('name, phone, logo_url, cor_primaria, nome_fantasia_pdf, owner_user_id').eq('id', orgId).maybeSingle(),
    service.from('endereco').select('*').eq('organization_id', orgId).maybeSingle(),
  ])
  if (!org) return null

  const ownerId = (org as { owner_user_id?: string | null }).owner_user_id ?? null
  let owner: OfficeBranding['owner'] = null
  if (ownerId) {
    const { data: p } = await service.from('profiles').select('full_name, oab_number, oab_uf').eq('id', ownerId).maybeSingle()
    owner = {
      fullName: p?.full_name ?? null,
      oabNumber: p?.oab_number ?? null,
      oabUf: p?.oab_uf ?? null,
    }
  }

  let logo: OfficeBranding['logo'] = null
  const logoPath = (org as { logo_url?: string | null }).logo_url ?? null
  if (logoPath) {
    const { data: blob } = await service.storage.from(LOGO_BUCKET).download(logoPath)
    if (blob) {
      logo = {
        buffer: Buffer.from(await blob.arrayBuffer()),
        mime: blob.type || 'image/png',
      }
    }
  }

  const _nullOrStr = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v : null)
  const displayName = _nullOrStr((org as { nome_fantasia_pdf?: string | null }).nome_fantasia_pdf) ?? org.name

  return {
    displayName,
    phone: _nullOrStr(org.phone),
    primaryColorHex: _nullOrStr((org as { cor_primaria?: string | null }).cor_primaria),
    logo,
    endereco: end ? {
      logradouro: _nullOrStr(end.logradouro),
      numero: _nullOrStr(end.numero),
      complemento: _nullOrStr(end.complemento),
      bairro: _nullOrStr(end.bairro),
      cidade: _nullOrStr(end.cidade),
      estado: _nullOrStr(end.estado),
      cep: _nullOrStr(end.cep),
      cnpj: _nullOrStr(end.cnpj),
    } : null,
    owner,
  }
}

// Monta linha compacta de endereço: "Rua X, 123 — Bairro, Cidade/UF · CEP 00000-000"
export function formatAddressLine(e: OfficeBranding['endereco']): string {
  if (!e) return ''
  const left = [e.logradouro, e.numero].filter(Boolean).join(', ')
  const leftWithComp = e.complemento ? `${left} ${e.complemento}` : left
  const place = [e.bairro, [e.cidade, e.estado].filter(Boolean).join('/')].filter(Boolean).join(', ')
  const cepPart = e.cep ? `CEP ${e.cep}` : ''
  return [leftWithComp, place, cepPart].filter((x) => x && x.length > 0).join(' · ')
}

// Monta a identificação do titular pro rodapé: "Dr. Fulano · OAB/SP 123456"
export function formatOwnerLine(o: OfficeBranding['owner']): string {
  if (!o) return ''
  const name = o.fullName ?? ''
  const oab = o.oabNumber && o.oabUf ? `OAB/${o.oabUf} ${o.oabNumber}` : ''
  return [name, oab].filter(Boolean).join(' · ')
}
