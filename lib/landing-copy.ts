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
    detail: 'CF/88 e ADCT, CC, CPC, CDC, CLT, ECA, LBI, Lei do Inquilinato e LINDB.',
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
    body: 'Você recebe a minuta, ajusta o que for necessário e aprova. A responsabilidade profissional é sua.',
  },
] as const

export const DIFERENCIAIS_CARDS = [
  {
    title: 'Jardim Murado — base jurídica própria',
    body:
      '5.204 artigos de legislação brasileira indexados: Constituição de 1988 e ADCT, Códigos Civil, de Processo Civil, de Defesa do Consumidor, do Trabalho, ECA, LBI, Lei do Inquilinato e LINDB. A IA consulta a lei antes de escrever, não depois.',
  },
  {
    title: 'Jurista humano no ciclo',
    body:
      'Diferente das IAs de prateleira, o Pennajus é continuamente treinado por um jurista brasileiro que valida, refina e expande as regras que orientam a produção. É IA com dedo de advogado.',
  },
  {
    title: 'Conformidade com a Portaria CNJ 374/2026',
    body:
      'Cada citação legal gerada pelo sistema vem com atribuição automática de fonte. Rastreabilidade do início ao fim, pronta pra auditoria interna e para o CNJ.',
  },
  {
    title: 'Controle final sempre do advogado',
    body:
      'A plataforma produz, você revisa e aprova. O Pennajus é ferramenta profissional — não substitui nem assume responsabilidade técnica. Alinhamento pleno com o Estatuto da OAB.',
  },
] as const

export const APRENDIZADO_COPY = {
  title: 'A IA fica mais precisa a cada semana.',
  paragraph:
    'O Pennajus cresce com o uso. Novas áreas, novas teses e novos padrões de redação são incorporados continuamente pelo jurista curador. Os escritórios que entram na janela do piloto participam dessa evolução desde o dia um.',
  bullets: [
    'Novas regras jurídicas são adicionadas sem recadastro, sem update de versão.',
    'Seu escritório vê o sistema ficar mais afiado em tempo real.',
  ] as ReadonlyArray<string>,
  ctaLabel: 'Entrar agora',
} as const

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
