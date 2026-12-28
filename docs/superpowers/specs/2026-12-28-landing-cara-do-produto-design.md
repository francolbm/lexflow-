# Landing — "A cara do produto" (seção nova)

**Data:** 2026-12-28
**Decisão:** Franco aprovou arco, formato (mockups React), conteúdo e layout zigzag em brainstorming inline.

## Intenção

Visitante de pennajus.com hoje não VÊ o produto. Só lê texto sobre ele. Esta
seção nova mostra 3 "telas" ilustrativas da plataforma dentro da própria
landing, contando a história **"você digita 3 linhas → sai uma peça pronta,
fundamentada e auditada"**.

Começa simples (do lado do advogado), termina poderoso (o que o sistema
entrega). Dupla mensagem: "é fácil" + "é sério".

## Why

Pré-piloto 20/01/2027. A landing precisa converter escritórios que caem
nela sem conhecer a marca. Advogado é visual: quer ver o produto antes de
pedir acesso. Hoje a página responde "o que faz" mas não "como parece".

## Goals

- Visitante enxerga a jornada de uso em < 10 segundos
- Transmite "simples de começar" + "poderoso no resultado"
- Segue a identidade da landing (navy #0a192f + dourado #d4af37 + cream)
- Layout zigzag cinematográfico no desktop, stack vertical no mobile

## Non-goals

- Não usar screenshot real da plataforma (B foi escolhido sobre A)
- Não mostrar dados reais de cliente
- Não virar um tour interativo — é narrativa estática

## Anti-goals

- "Falhar se parecer templated/genérico" — tem que reforçar a identidade
  PennaJus, não parecer qualquer SaaS
- "Falhar se as telas não parecerem um produto real" — mockup tem que
  convencer visualmente mesmo sem ser screenshot

## Constraints

- Paleta travada: navy #0a192f + #0d1f38 + #112240, dourado #d4af37,
  cream #f4ecd8, cinzas claros pra texto
- Componentes vêm de `@/components/ui/*` (shadcn) onde fizer sentido
- Copy em pt-BR
- Mobile-first, responsivo

## Approaches (consideradas)

**A — Screenshot real da plataforma.** Descartada: alto custo (criar
demandas de teste, popular dados, tirar prints, tratar), risco de mostrar
dados reais, e desatualiza quando a UI mudar.

**B — Mockup estilizado em React (ESCOLHIDA).** Desenho 3 componentes
dentro da própria landing, imitando telas reais mas controlados. Vantagens:
controle total do conteúdo, nunca "desatualiza", estética coesa com o
restante da landing, posso otimizar pra legibilidade em qualquer tamanho.

**C — Mistura.** Soma vantagens mas soma trabalhos; e o problema da foto
desatualizar continua.

## Design — conteúdo das 3 telas

**Mock 1 — "Briefing" (simples)**
- Título: `Ação de cobrança — Energisa Sergipe`
- Chips: Consumidor · Petição Inicial · Urgência Alta
- Campo texto grande: *"Cliente teve conta inflacionada em 340%..."* (3-4
  linhas visíveis)
- Botão dourado: `Enviar pra produção`
- **Impressão alvo:** cabem 4 campos na tela. É fácil começar.

**Mock 2 — "Produção" (em movimento)**
- Barra de progresso: **73%** (dourada)
- Lista de agentes com status:
  - ✅ Pesquisador consultou CDC, CPC e STJ
  - ✅ Redator montou 4 seções + pedidos
  - ⏳ Auditor verificando 3 citações…
- Rodapé: "Jardim Murado consultado · 12 artigos citados"
- **Impressão alvo:** tem gente (artificial) trabalhando por você agora.

**Mock 3 — "Peça pronta" (profissional)**
- Documento renderizado em aspecto A4 (header com logo escritório + corpo)
- Texto visível (trecho): *"...nos termos do art. 42, parágrafo único, do
  CDC..."*
- Selo dourado lateral: **"Fonte verificada • CNJ 374/2026"**
- Botões embaixo: `Baixar .docx` · `Revisar` · `Enviar ao cliente`
- **Impressão alvo:** a peça já tá na mesa, formatada, auditada.

## Design — layout da seção

**Zigzag cinematográfico** (desktop) / stack vertical (mobile):

```
┌────────────┐    ┌─────────────────────┐
│  [Mock 1]  │    │ "Você digita o caso  │
│            │    │  em linguagem..."    │
└────────────┘    └─────────────────────┘

┌─────────────────────┐    ┌────────────┐
│ "Agentes especialis- │    │  [Mock 2]  │
│  tas pesquisam e..." │    │            │
└─────────────────────┘    └────────────┘

┌────────────┐    ┌─────────────────────┐
│  [Mock 3]  │    │ "A peça chega pron-  │
│            │    │  ta pra sua revisão."│
└────────────┘    └─────────────────────┘
```

Entre o header da seção e os 3 blocos: uma headline e subcopy curta.

## Posição na landing

Entre **ComoFuncionaSection** e **DiferenciaisSection**. "Como funciona"
dá o passo-a-passo; "Cara do produto" mostra visualmente o que ele viu
narrado; "Diferenciais" encerra com os pilares da marca.

## O que fica pro builder

- Nomes de componentes (`CaraDoProdutoSection.tsx` + 3 sub-mocks)
- Copy exata dos textos de apoio entre os mocks (inspirada em
  `COMO_FUNCIONA_STEPS` de `lib/landing-copy.ts`)
- Micro-animações opcionais (ex: barra de progresso pulsando, checkmarks
  aparecendo) — dentro do princípio "motion sparingly" da landing
- Testes: expandir `lib/landing-copy.test.ts` pra travar os textos novos
