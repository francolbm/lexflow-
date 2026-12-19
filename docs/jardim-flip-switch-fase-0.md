# Jardim Murado Fase 0 — Flip-Switch Day

> Checklist operacional pra levar o RAG mínimo pra produção. Todas as Tasks 1-6 estão feitas em localhost e testadas (595/595, tsc clean). Este documento é o único ponto de contato com produção.

## Pré-requisitos antes de começar

- [ ] **Voyage AI** com cartão cadastrado (free tier só aguenta 10 RPM; pay-as-you-go destrava 2000 RPM). Dos 5.206 chunks estimados, free ~90min, pago ~5min.
- [ ] **OpenAI** com hard limit configurado em US$ 5/mês (defesa em profundidade — fallback só dispara se Voyage morrer).
- [ ] **Backup do banco Supabase** via Snapshot no Dashboard antes de aplicar v2_6a.
- [ ] **Variáveis de ambiente no Vercel** conferidas: `VOYAGE_API_KEY`, `OPENAI_API_KEY` (já devem existir da Fase 0 local).
- [ ] **`.env.local.prod`** criado localmente (gitignored) com:
  ```
  VOYAGE_API_KEY=<prod>
  OPENAI_API_KEY=<prod>
  SUPABASE_URL=https://<project>.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=<prod service role>
  ```
  → Essa chave é SEPARADA da publishable que fica no `.env.local` cliente; pegar no Dashboard Supabase → Settings → API.

## Sequência rígida — ordem importa

### 1. Autorização pra migration
Pedir ao Franco: **"Autorização pra aplicar migration v2_6a em produção?"**
PARAR até receber texto digitado: **`autorizo migration v2_6a`**

### 2. Aplicar migration em prod
Supabase Dashboard → SQL Editor → colar `db/migrations/v2_6a_jardim_pgvector.sql` → Run.

Verificar:
```sql
-- pgvector instalado em schema correto
SELECT extname, extnamespace::regnamespace FROM pg_extension WHERE extname='vector';
-- esperado: vector | extensions

-- tabela criada, vazia
SELECT count(*) FROM knowledge_chunks;
-- esperado: 0

-- RPC presente
SELECT proname FROM pg_proc WHERE proname='match_knowledge_chunks';
-- esperado: 1 linha
```

Se der problema: `db/migrations/v2_6a_rollback.sql` reverte.

### 3. Autorização pra ingestão
Pedir ao Franco: **"Migration aplicada. Autorização pra rodar ingestão one-shot (~5.206 chunks via Voyage, ~5-20min)?"**
PARAR até receber: **`autorizo ingestao jardim`**

### 4. Dry-run em prod (confirma mapeamento sem gravar)
```bash
npx tsx --env-file=.env.local.prod scripts/ingest-jardim.ts --dry-run --allow-remote
```
Esperado: 10 linhas `[dry-run] X: would upsert N chunks`, total ~5206.

### 5. Ingestão real em prod
```bash
npx tsx --env-file=.env.local.prod scripts/ingest-jardim.ts --allow-remote
```
Esperado: ~5-20min; stdout JSON por lei com `voyage_count`, `openai_fallback_count`, `duration_ms`.

**Anotar:** fallback OpenAI total deve ser < 5% do total.

### 6. Verificação de contagem pós-ingestão
```sql
SELECT codigo, count(*) FROM knowledge_chunks GROUP BY codigo ORDER BY codigo;
```
Esperado (ordens de grandeza, não números exatos):
- ADCT ~148, CC ~2046, CDC ~119, CF ~276, CLT ~922, CPC ~1073, ECA ~267, LBI ~127, LINDB ~19, LLOC ~90
- **Total ~5187**. Se vier abaixo de 5000, parar e investigar antes de ligar flag.

### 7. Smoke de queries manuais
Executar 10 queries representativas (via psql ou RPC direto) e conferir top-5:
- `boa-fé processual` → esperar CPC Art. 5
- `contraditório e ampla defesa` → esperar CF Art. 5º LV
- `prazo recursal` → esperar CPC arts da parte recursal
- `dano moral` → esperar CC Art. 186
- `defeito do produto` → esperar CDC arts 12-14
- `direitos do idoso` → não deve retornar nada forte (fora do escopo Fase 0)
- `justa causa` → esperar CLT Art. 482
- `guarda compartilhada` → esperar CC + ECA
- `locação de imóvel` → esperar Lei 8.245
- `princípio da dignidade da pessoa humana` → esperar CF Art. 1º III

Confirmar que top-5 é jurídica e semanticamente coerente. Se >2 queries derem resultado sem sentido, parar.

### 8. Autorização pra flag
Pedir ao Franco: **"Ingestão completa, 10 queries validadas. Autorização pra ligar `NEXT_PUBLIC_FEATURE_JARDIM_RAG=true` no Vercel?"**
PARAR até receber: **`autorizo flag jardim`**

### 9. Ligar flag no Vercel
Vercel Dashboard → Project PennaJus → Settings → Environment Variables → `NEXT_PUBLIC_FEATURE_JARDIM_RAG=true` em **Production**.

Vercel redeploy automático (~2min).

### 10. Verificação pós-deploy
Testar 3 demandas reais via `/admin`:
- Confirma que o bloco "FONTES DO JARDIM MURADO" aparece no `audit_logs`
- Confirma que a URN é citada no texto da minuta gerada

Query:
```sql
SELECT action, extra FROM audit_logs
WHERE action = 'jardim_retrieve' OR extra::text LIKE '%JARDIM MURADO%'
ORDER BY created_at DESC LIMIT 10;
```

## Rollback

### Rollback instantâneo (flag off)
Vercel → Environment Variables → `NEXT_PUBLIC_FEATURE_JARDIM_RAG=false`.
Redeploy automático. RAG some do Produtor. Dados ficam no banco.

### Rollback total
Flag off primeiro. Depois SQL Editor → `db/migrations/v2_6a_rollback.sql`.
Perde `knowledge_chunks` e o RPC. pgvector extension e schema `extensions` ficam (outras migrations podem depender).

## Pós-flip

- [ ] Monitorar p95 do retrieve nas primeiras 24h
- [ ] Rate de fallback OpenAI vs Voyage (meta: < 5%)
- [ ] Spot-check 20 minutas: a URN aparece citada?
- [ ] Atualizar memória: renomear `fase-0-jardim-murado-em-andamento.md` → `fase-0-jardim-murado-em-producao.md`
- [ ] Desbloquear Fase 1 (Canal de Lacunas Jurista Treinador)

## Convenções herdadas (CLAUDE.md)

- **Nada é escrito em prod sem autorização digitada do Franco** (3 pontos de parada acima).
- **Push na main publica em Vercel** — já feito em múltiplos commits locais, mas o Vercel só reage ao push do remote. Push pra `origin/main` conta como deploy.
- **MCP Supabase apply_migration vem falhando silenciosamente** → usar SQL Editor manual.
