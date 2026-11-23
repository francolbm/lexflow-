-- PennaJus v2 — SEED DE DESENVOLVIMENTO (NÃO APLICAR sem a frase de autorização digitada pelo Franco).
-- Cria assistente@pro.test na organização do pro@pennajus.com. Senha: Teste@Pennajus2026!
-- Execução prevista pelo script (Admin API do Supabase), não por SQL puro, porque o usuário
-- precisa ser criado em auth.users com senha:
--   1) auth.admin.createUser({ email: 'assistente@pro.test', password: 'Teste@Pennajus2026!', email_confirm: true,
--        user_metadata: { full_name: 'Assistente Pro (teste)' } })
--   2) o trigger de signup cria o profile; conferir profiles.role (deve ser o papel comum, NUNCA admin/operador)
--   3) o INSERT abaixo.

INSERT INTO public.organization_members (organization_id, user_id, role, status, is_reviewer)
SELECT om.organization_id, '<USER_ID_CRIADO>'::uuid, 'assistant', 'active', false
FROM public.organization_members om
JOIN public.profiles p ON p.id = om.user_id
WHERE p.email = 'pro@pennajus.com' AND om.role = 'admin'
ON CONFLICT DO NOTHING;
