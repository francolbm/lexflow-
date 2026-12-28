// Copy constants da landing pennajus.com
// Fonte: docs/superpowers/specs/2026-12-23-landing-pennajus-piloto-design.md
// Textos verbatim — alterar exige revisão da spec.

export interface HeadlineToken {
  text: string
  tone: 'default' | 'gold'
}

export const HERO_COPY = {
  badge: 'IA JURÍDICA COM JURISTA HUMANO NO CICLO',
  headline: [
    { text: 'Peças jurídicas com a precisão que seu escritório exige — e a ', tone: 'default' },
    { text: 'segurança que a OAB espera.', tone: 'gold' },
  ] as ReadonlyArray<HeadlineToken>,
  subcopy:
    'O Pennajus combina agentes de IA treinados em legislação brasileira, revisão contínua por jurista humano e controle final pelo advogado do escritório. Produção rápida, rastreável e compatível com a Portaria CNJ 374/2026.',
  ctaPrimary: 'Solicitar Acesso',
  ctaSecondary: 'Como funciona',
  microcopy: 'Sem fidelidade · Teste grátis no plano Pro · Suporte em pt-BR',
} as const

export const PROOF_ITEMS = [
  {
    title: '5.204 artigos de legislação brasileira indexados',
    detail: 'CF/88 e ADCT, CC, CPC, CDC, CLT, ECA, LBI, Lei do Inquilinato e LINDB. Biblioteca de 29 mil modelos de peças em incorporação a partir do piloto.',
  },
  {
    title: 'Conformidade com a Portaria CNJ 374/2026',
    detail: 'Atribuição automática de fonte em cada citação.',
  },
  {
    title: 'Criptografia e isolamento por escritório',
    detail: 'Compatível com a LGPD, inclusive quanto à transferência internacional de dados.',
  },
] as const

export const COMO_FUNCIONA_STEPS = [
  {
    title: 'Briefing do advogado',
    body: 'Você descreve o caso em linguagem natural e junta documentos de apoio.',
  },
  {
    title: 'Agentes de IA + Jardim Murado',
    body: 'Agentes especializados consultam nossa base própria de legislação e jurisprudência indexada.',
  },
  {
    title: 'Jurista curador refina',
    body: 'Um jurista humano mantém e expande continuamente as regras de redação do sistema.',
  },
  {
    title: 'Revisão do advogado',
    body: 'Você recebe a minuta, ajusta o que melhor se adapta ao seu escritório e, somente após sua aprovação, o Pennajus libera a versão final.',
  },
] as const

export const DIFERENCIAIS_CARDS = [
  {
    title: 'Jardim Murado — base jurídica própria',
    body:
      '5.204 artigos de legislação brasileira indexados: Constituição de 1988 e ADCT, Códigos Civil, de Processo Civil, de Defesa do Consumidor, do Trabalho, ECA, LBI, Lei do Inquilinato e LINDB. A IA consulta a lei antes de escrever, não depois. Biblioteca de 29 mil modelos de peças a ser incorporada por área a partir do piloto, ampliando o repertório da IA.',
  },
  {
    title: 'Jurista humano no ciclo',
    body:
      'Diferente das IAs de prateleira, o Pennajus é continuamente treinado por um jurista brasileiro que valida, refina e expande as regras que orientam a produção. IA criada por advogados e pronta para a realidade da prática profissional.',
  },
  {
    title: 'Conformidade com a Portaria CNJ 374/2026',
    body:
      'Cada citação legal gerada pelo sistema vem com atribuição automática de fonte. Rastreabilidade do início ao fim, pronta pra auditoria interna e para o CNJ.',
  },
  {
    title: 'Controle final sempre do advogado',
    body:
      'O Pennajus acelera a produção sem tirar o seu olhar do caminho. Cada peça passa pela sua revisão antes de sair — como manda o Estatuto da OAB e como o cliente espera do seu escritório.',
  },
] as const

export const CARA_DO_PRODUTO_COPY = {
  sectionTitle: [
    { text: 'Simples pra começar. ', tone: 'default' },
    { text: 'Poderoso no resultado.', tone: 'gold' },
  ] as ReadonlyArray<HeadlineToken>,
  sectionSubcopy:
    'Você descreve o caso em linguagem natural. A plataforma pesquisa, redige e audita. A peça chega pronta pra sua revisão, com citações e fontes verificadas.',
  step1: {
    label: '1. Você escreve',
    headline: 'Um briefing enxuto, do seu jeito.',
    body: 'Sem formulário gigante. Descreve o caso, anexa documentos de apoio e envia. O resto é com o Pennajus.',
    mock: {
      title: 'Ação de cobrança — Energisa Sergipe',
      area: 'Consumidor',
      tipo: 'Petição Inicial',
      urgencia: 'Alta',
      descricao: 'Cliente teve fatura de energia inflacionada em 340% no mês de outubro, mesmo sem alteração de consumo. Negativação indevida após recusa de pagamento. Buscamos declaratória de inexistência de débito, restituição em dobro e indenização por danos morais.',
      ctaLabel: 'Enviar pra produção',
    },
  },
  step2: {
    label: '2. Agentes trabalham',
    headline: 'Pesquisa, redação e auditoria em paralelo.',
    body: 'Pesquisador consulta o Jardim Murado. Redator monta a peça. Auditor valida cada citação legal. Você acompanha em tempo real.',
    mock: {
      status: 'Em produção IA',
      progresso: 73,
      agentes: [
        { label: 'Pesquisador consultou CDC, CPC e jurisprudência STJ', done: true },
        { label: 'Redator montou 4 seções + pedidos', done: true },
        { label: 'Auditor verificando 3 citações…', done: false },
      ],
      rodape: 'Jardim Murado consultado · 12 artigos citados',
    },
  },
  step3: {
    label: '3. Peça pronta',
    headline: 'Formatada, fundamentada, auditada.',
    body: 'A minuta chega com citações atribuídas, pronta pro seu olhar final. Baixa em .docx com o visual do escritório ou segue direto pro cliente.',
    mock: {
      tituloDocumento: 'PETIÇÃO INICIAL',
      trechoCorpo:
        '...nos termos do art. 42, parágrafo único, do Código de Defesa do Consumidor, cumulado com o entendimento consolidado do Superior Tribunal de Justiça...',
      selo: 'Fonte verificada · CNJ 374/2026',
      botoes: ['Baixar .docx', 'Revisar', 'Enviar ao cliente'] as ReadonlyArray<string>,
    },
  },
} as const

export const APRENDIZADO_COPY = {
  title: 'A IA fica mais precisa a cada semana.',
  paragraph:
    'O Pennajus aprende e se adapta individualmente ao seu escritório. Aplicando as suas teses mais recorrentes e a sua metodologia de escrita, a peça sai pronta e com a sua cara.',
  bullets: [
    'Novas regras jurídicas são adicionadas sem recadastro, sem update de versão.',
    'Seu escritório vê o sistema ficar mais afiado em tempo real.',
  ] as ReadonlyArray<string>,
  ctaLabel: 'Entrar agora',
} as const

export const COUNTDOWN_COPY = {
  title: [
    { text: 'Penna', tone: 'default' },
    { text: 'Jus', tone: 'gold' },
    { text: ' abre em breve', tone: 'default' },
  ] as ReadonlyArray<HeadlineToken>,
  subtitle: 'Faltam para o lançamento do piloto',
  finishedTitle: [
    { text: 'Penna', tone: 'default' },
    { text: 'Jus', tone: 'gold' },
    { text: ' está no ar', tone: 'default' },
  ] as ReadonlyArray<HeadlineToken>,
  finishedSubtitle: 'Reserve o acesso do seu escritório agora mesmo.',
  ctaLabel: 'Reservar meu acesso',
  dismissLabel: 'Não mostrar novamente',
  labels: {
    days: 'dias',
    hours: 'horas',
    minutes: 'minutos',
    seconds: 'segundos',
  },
} as const

// Alvo do piloto: 20/01/2027 às 09:00 horário de Brasília.
export const PILOTO_TARGET_ISO = '2027-01-20T09:00:00-03:00'

export const FAQ_ITEMS = [
  {
    question: 'O Pennajus substitui o advogado?',
    answer:
      'Não. O Pennajus é uma ferramenta de produção documental. Toda peça gerada passa pela revisão e aprovação de um advogado do escritório contratante, que mantém integralmente a responsabilidade técnica e ética perante a OAB.',
  },
  {
    question: 'Como vocês garantem que a IA não inventa jurisprudência?',
    answer:
      'O Pennajus consulta uma base própria de legislação brasileira (Jardim Murado — 5.204 artigos indexados) antes de redigir. Cada citação legal sai com atribuição automática de fonte, em conformidade com a Portaria CNJ 374/2026. Quando a base é insuficiente, o sistema sinaliza e pede complementação, em vez de inventar.',
  },
  {
    question: 'Meus dados ficam seguros?',
    answer:
      'Criptografia em trânsito e em repouso, isolamento por escritório, logs de auditoria. Pennajus é compatível com a LGPD, inclusive quanto à transferência internacional de dados (capítulo V da Lei 13.709/2018); o tratamento de dados pessoais está detalhado na política de privacidade da plataforma.',
  },
  {
    question: 'Posso cancelar quando quiser?',
    answer:
      'Sim. Não há fidelidade. O cancelamento é feito direto no painel; o acesso permanece até o fim do ciclo pago.',
  },
  {
    question: 'Vocês oferecem treinamento para o escritório?',
    answer:
      'Sim. Todo escritório contratante recebe treinamento inicial em videochamada e suporte contínuo via e-mail durante todo o contrato.',
  },
] as const
