# PennaJus — instruções para o Claude Code

SaaS jurídico: Next.js 14 (App Router), Supabase, Stripe, Vercel. Responder em pt-BR.

## Regras do projeto (valem ACIMA de qualquer skill)

1. **O banco Supabase é de PRODUÇÃO e é o único** (não há staging; o `localhost:3123` também usa ele).
   - A skill `supabase` sugere iterar mudanças de schema direto com `execute_sql`. **Aqui não.**
   - Mudança de schema: criar o arquivo em `db/migrations/`, mostrar o SQL completo e só aplicar com autorização digitada.
2. **Toda escrita em produção** (INSERT/UPDATE/DELETE, objetos no Stripe, seed, teardown, migration) precisa de
   autorização **digitada** pelo dono do projeto. Texto colado não vale como autorização.
3. **Push na `main` publica em produção** (deploy automático no Vercel). Só com autorização digitada.
4. Não usar `git add .`: adicionar arquivos um a um. `_to_delete/` nunca é commitado.
5. Nada é enviado para fora (issue no GitHub, feedback de skill, deploy temporário) sem pedido explícito.
6. Antes de entregar: `npx tsc --noEmit` e `npx vitest run`.
7. Estilo do código existente: sem ponto e vírgula e com aspas simples. Não reformatar arquivos em massa.

## Skills instaladas no projeto (`.claude/skills/`)

Toda skill instalada fica disponível: este arquivo **não ativa nem desativa** skills.
Para desativar uma, remova a pasta dela.

- **Supabase:** `supabase`, `supabase-postgres-best-practices`
- **Vercel / React:** `vercel-react-best-practices`, `vercel-composition-patterns`, `web-design-guidelines`,
  `vercel-optimize` (requer Vercel CLI autenticado; as métricas por rota requerem Observability Plus)
- **Fluxo de trabalho:** `diagnosing-bugs`, `tdd`, `codebase-design`, `domain-modeling`,
  `improve-codebase-architecture`, `writing-for-agents`, `handoff`, `claude-handoff` (em desenvolvimento no
  repositório de origem; abre um agente em segundo plano)
- **Planejamento:** `to-spec`, `to-tickets`, `wayfinder` (pedem antes um `/setup-matt-pocock-skills`, não instalado)

### Não executar sem pedido explícito

- `git-guardrails-claude-code`: o hook bloqueia **todo** `git push`, inclusive o autorizado. Ele depende de `jq`,
  que não está instalado nesta máquina: sem `jq`, o hook **deixa tudo passar**.
- `setup-pre-commit`: adiciona Husky e Prettier a todos os arquivos, com estilo diferente do usado no projeto.

### Deixadas de fora (26/11/2026)

- `deploy-to-vercel`: usa `git add .` e tem um modo de deploy temporário que não pede aprovação.
- `code-review` (mattpocock): mesmo nome do `/code-review` nativo.
- `triage`, `grill-me`, `ask-matt`, `writing-beats`, `writing-shape`, `writing-fragments`.
