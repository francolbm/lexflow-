import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { PLANS, isPlanCode, normalizeSubscriptionStatus } from '@/lib/types'
import { validateInvitePayload, type MemberOrgRole } from '@/lib/member-invite'
import { onlyDigits } from '@/lib/br-format'

// Mapeia o papel de organização (app_role) para o papel exibido no perfil.
const PROFILE_ROLE: Record<string, string> = {
  lawyer: 'advogado',
  assistant: 'assistente',
  admin: 'advogado', // admin do ESCRITÓRIO é cliente; profiles.role 'admin' = equipe PennaJus
}

function gerarSenhaTemporaria(): string {
  // 12 caracteres, base64 url-safe, sem ambiguidade de padding.
  return randomBytes(9).toString('base64').replace(/[+/=]/g, '').slice(0, 12) + 'A9'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const orgId: string = body.orgId
    const email: string = (body.email || '').trim().toLowerCase()
    const fullName: string = (body.fullName || '').trim()
    const cpfRaw: string = (body.cpf || '').trim()
    const phoneRaw: string = (body.phone || '').trim()
    const oabNumber: string = (body.oabNumber || '').trim()
    const oabUf: string = (body.oabUf || '').trim()
    const orgRole: MemberOrgRole = body.orgRole

    if (!orgId) {
      return NextResponse.json({ error: 'orgId é obrigatório.' }, { status: 400 })
    }

    // Validação canônica compartilhada com o frontend (lib/member-invite).
    const check = validateInvitePayload({ fullName, email, cpf: cpfRaw, phone: phoneRaw, orgRole, oabNumber, oabUf })
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 })
    }

    // Armazenados sempre em dígitos puros.
    const cpf = onlyDigits(cpfRaw)
    const phone = onlyDigits(phoneRaw)

    // 1) Autenticação: quem chama precisa ser gestor (admin) do escritório.
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const serviceClient = createServiceClient()

    const { data: requesterMembership } = await serviceClient
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single()

    if (!requesterMembership || requesterMembership.role !== 'admin') {
      return NextResponse.json({ error: 'Apenas um administrador do escritório pode cadastrar membros.' }, { status: 403 })
    }

    // 2) Gate de plano: só planos com escritório (Pro/Premium), com assinatura
    //    ativa ou em trial, podem cadastrar membros.
    const { data: sub } = await serviceClient
      .from('subscriptions')
      .select('plan_code, status')
      .eq('organization_id', orgId)
      .single()

    const planCode: unknown = sub?.plan_code
    const status = normalizeSubscriptionStatus(sub?.status)
    const statusOk = status === 'active' || status === 'trialing'
    if (!isPlanCode(planCode) || !PLANS[planCode].hasOffice || !statusOk) {
      return NextResponse.json(
        { error: 'O cadastro de membros está disponível apenas nos planos Pro e Premium com assinatura ativa.' },
        { status: 403 }
      )
    }

    // 3) Se já existe conta com esse e-mail, apenas vincula (não recria).
    const { data: existingProfile } = await serviceClient
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single()

    let userId: string
    let tempPassword: string | null = null
    let invited = false

    if (existingProfile) {
      userId = existingProfile.id

      const { data: alreadyMember } = await serviceClient
        .from('organization_members')
        .select('id')
        .eq('organization_id', orgId)
        .eq('user_id', userId)
        .maybeSingle()

      if (alreadyMember) {
        return NextResponse.json({ error: 'Este usuário já é membro deste escritório.' }, { status: 400 })
      }
    } else {
      // 4) Preferência: convite por e-mail (o membro define a própria senha).
      //    Fallback automático para senha temporária se o e-mail do Supabase
      //    Auth ainda não estiver configurado.
      // `request.nextUrl.origin` traz scheme + host corretos tanto em prod
      // (https://pennajus.com) quanto em dev (http://localhost:3001).
      const base = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
      // IMPORTANTE: Supabase Auth exige trocar o `code` por sessão via /auth/callback antes
      // de ir pra /alterar-senha. Sem esse salto, a página de alterar senha não encontra
      // sessão ativa e redireciona pra home. Mesmo padrão do recuperar-senha.
      const redirectTo = `${base}/auth/callback?next=/alterar-senha`

      const { data: inviteData, error: inviteErr } = await serviceClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName, email },
        redirectTo,
      })

      if (!inviteErr && inviteData?.user) {
        userId = inviteData.user.id
        invited = true
      } else {
        tempPassword = gerarSenhaTemporaria()
        const { data: authData, error: createErr } = await serviceClient.auth.admin.createUser({
          email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { full_name: fullName, email },
        })
        if (createErr || !authData.user) {
          return NextResponse.json(
            { error: 'Erro ao criar conta: ' + (createErr?.message || inviteErr?.message || 'desconhecido') },
            { status: 400 }
          )
        }
        userId = authData.user.id
      }

      await serviceClient.from('profiles').upsert({
        id: userId,
        full_name: fullName,
        email,
        role: PROFILE_ROLE[orgRole],
        cpf,
        phone,
        oab_number: oabNumber,
        oab_uf: oabUf,
        // oab_verified fica false; será validado pela API da OAB depois.
      })
    }

    // 5) Vincula ao escritório com o papel de organização correto.
    const { error: linkErr } = await serviceClient.from('organization_members').insert({
      organization_id: orgId,
      user_id: userId,
      role: orgRole,
      status: 'active',
    })

    if (linkErr) {
      return NextResponse.json({ error: 'Erro ao vincular ao escritório: ' + linkErr.message }, { status: 500 })
    }

    // 6) Auditoria.
    await serviceClient.from('audit_logs').insert({
      organization_id: orgId,
      user_id: user.id,
      action: existingProfile ? 'member_linked' : 'member_created',
      entity: 'organization_members',
      entity_id: userId,
      new_data: { email, org_role: orgRole, profile_role: PROFILE_ROLE[orgRole], created: !existingProfile, invited },
    })

    return NextResponse.json({
      success: true,
      userId,
      created: !existingProfile,
      invited,
      // Senha temporária só é devolvida no fallback (e-mail não configurado).
      tempPassword,
      message: existingProfile
        ? 'Usuário existente vinculado ao escritório.'
        : invited
          ? `Convite enviado por e-mail para ${email}. O membro define a senha pelo link recebido.`
          : 'Membro criado e vinculado. Repasse a senha temporária com segurança.',
    })
  } catch (error: any) {
    console.error('criar-membro error:', error)
    return NextResponse.json({ error: 'Erro interno: ' + error.message }, { status: 500 })
  }
}
