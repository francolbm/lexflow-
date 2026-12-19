import { describe, it, expect } from 'vitest'
import { parseFrontmatter, parseArticles, parseLawDocument, parseConstitutionDocument } from './parser'

const SAMPLE_META = {
  titulo: 'Lei nº 10.406 de 10/01/2002',
  tipo: 'Lei Ordinária',
  numero: '10406',
  data: '2002-01-10',
  ementa: 'Institui o Código Civil.',
  situacao: 'Em vigor',
  revogada: false,
  versao_texto: 'compilada (texto vigente)',
  urn: 'urn:lex:br:federal:lei:2002-01-10;10406',
  fonte: 'https://normas.leg.br/?urn=urn:lex:br:federal:lei:2002-01-10;10406',
  baixado_em: '2026-10-13',
}

describe('parseFrontmatter', () => {
  it('extrai campos obrigatórios do YAML', () => {
    const md = `---
titulo: "Lei nº 10.406 de 10/01/2002"
tipo: "Lei Ordinária"
numero: "10406"
data: 2002-01-10
ementa: "Institui o Código Civil."
revogada: false
versao_texto: "compilada (texto vigente)"
urn: "urn:lex:br:federal:lei:2002-01-10;10406"
fonte: "https://normas.leg.br/?urn=urn:lex:br:federal:lei:2002-01-10;10406"
baixado_em: 2026-10-13
---
# corpo`
    const fm = parseFrontmatter(md)
    expect(fm.titulo).toBe('Lei nº 10.406 de 10/01/2002')
    expect(fm.tipo).toBe('Lei Ordinária')
    expect(fm.numero).toBe('10406')
    expect(fm.data).toBe('2002-01-10')
    expect(fm.ementa).toBe('Institui o Código Civil.')
    expect(fm.revogada).toBe(false)
    expect(fm.urn).toBe('urn:lex:br:federal:lei:2002-01-10;10406')
    expect(fm.baixado_em).toBe('2026-10-13')
  })

  it('aceita campos opcionais ausentes', () => {
    const md = `---
titulo: "Lei X"
tipo: "Lei Ordinária"
numero: "1"
data: 2000-01-01
versao_texto: "compilada"
urn: "urn:x"
fonte: "https://x"
baixado_em: 2026-10-13
---
# corpo`
    const fm = parseFrontmatter(md)
    expect(fm.ementa).toBeUndefined()
    expect(fm.situacao).toBeUndefined()
  })

  it('lança erro quando o YAML não tem fechamento', () => {
    const md = `---
titulo: "Lei X"
corpo sem fechar`
    expect(() => parseFrontmatter(md)).toThrow(/frontmatter/i)
  })
})

describe('parseArticles — cenário (a) revogações', () => {
  it('marca revogado=true quando o corpo do artigo é só a nota de revogação', () => {
    const md = `# Lei
**Art. 194.** *(Revogado pela Lei nº 11.280, de 16/2/2006, publicada no DOU de 17/2/2006, em vigor 90 dias após a publicação)*

**Art. 195.** O texto vigente permanece aqui.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks).toHaveLength(2)
    expect(chunks[0].numero).toBe('194')
    expect(chunks[0].revogado).toBe(true)
    expect(chunks[1].numero).toBe('195')
    expect(chunks[1].revogado).toBe(false)
  })
})

describe('parseArticles — cenário (b) artigos letra (206-A) e número com milhar (1.000)', () => {
  it('extrai número com letra sufixo (ex.: 206-A, 489-B)', () => {
    const md = `# Lei
**Art. 206.** texto.

**Art. 206-A.** texto do artigo letra.

**Art. 206-B.** mais um.

**Art. 207.** próximo normal.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks.map((c) => c.numero)).toEqual(['206', '206-A', '206-B', '207'])
  })

  it('extrai número com separador de milhar BR (ex.: Art. 1.000, 1.002)', () => {
    const md = `# Lei
**Art. 999.** última centena.

**Art. 1.000.** primeiro milhar.

**Art. 1.001.** próximo.

**Art. 1.079-A.** letra em milhar.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks.map((c) => c.numero)).toEqual(['999', '1.000', '1.001', '1.079-A'])
  })
})

describe('parseArticles — cenário (c) parágrafos (§, Parágrafo único)', () => {
  it('inclui §§ e "Parágrafo único" no mesmo chunk do artigo anterior', () => {
    const md = `# Lei
**Art. 50.** O caput.

**§ 1º** Primeiro parágrafo.

**§ 2º** Segundo parágrafo.

**Art. 51.** Outro artigo.

**Parágrafo único.** Parágrafo único deste.

**Art. 52.** Terceiro.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks).toHaveLength(3)
    expect(chunks[0].numero).toBe('50')
    expect(chunks[0].texto).toContain('O caput.')
    expect(chunks[0].texto).toContain('§ 1º')
    expect(chunks[0].texto).toContain('§ 2º')
    expect(chunks[1].numero).toBe('51')
    expect(chunks[1].texto).toContain('Parágrafo único')
    expect(chunks[1].texto).not.toContain('§ 1º')
  })
})

describe('parseArticles — cenário (d) incisos', () => {
  it('inclui incisos romanos (I, II, III, IV) no mesmo chunk do artigo', () => {
    const md = `# Lei
**Art. 188.** Não constituem atos ilícitos:

I - os praticados em legítima defesa;

II - a deterioração ou destruição da coisa alheia.

**Art. 189.** Próximo artigo.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks).toHaveLength(2)
    expect(chunks[0].numero).toBe('188')
    expect(chunks[0].texto).toContain('I - os praticados')
    expect(chunks[0].texto).toContain('II - a deterioração')
    expect(chunks[1].texto).not.toContain('I - ')
  })
})

describe('parseArticles — cenário (e) ementa sem corpo', () => {
  it('retorna lista vazia quando o corpo não tem nenhum artigo', () => {
    const md = `# Lei nº X

Esta lei institui algo.

Cumpra-se.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks).toEqual([])
  })
})

describe('parseArticles — cenário (f) hierarquia de headings', () => {
  it('acumula o breadcrumb de headings em `materia`', () => {
    const md = `# Lei

## PARTE GERAL

## LIVRO I — DAS PESSOAS

### TÍTULO I — DAS PESSOAS NATURAIS

#### CAPÍTULO I — DA PERSONALIDADE E DA CAPACIDADE

**Art. 1º** Toda pessoa é capaz.

#### CAPÍTULO II — DOS DIREITOS DA PERSONALIDADE

**Art. 11.** direitos da personalidade.

## LIVRO II — DOS BENS

**Art. 79.** São bens imóveis.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks).toHaveLength(3)
    expect(chunks[0].numero).toBe('1')
    expect(chunks[0].materia).toEqual([
      'PARTE GERAL',
      'LIVRO I — DAS PESSOAS',
      'TÍTULO I — DAS PESSOAS NATURAIS',
      'CAPÍTULO I — DA PERSONALIDADE E DA CAPACIDADE',
    ])
    expect(chunks[1].materia).toEqual([
      'PARTE GERAL',
      'LIVRO I — DAS PESSOAS',
      'TÍTULO I — DAS PESSOAS NATURAIS',
      'CAPÍTULO II — DOS DIREITOS DA PERSONALIDADE',
    ])
    // Novo LIVRO reseta a trilha nos níveis abaixo
    expect(chunks[2].materia).toEqual([
      'PARTE GERAL',
      'LIVRO II — DOS BENS',
    ])
  })
})

describe('parseArticles — metadados do chunk', () => {
  it('propaga urn, ementa_lei, fonte_url, baixado_em pro chunk (Portaria CNJ 374/2026 §5º)', () => {
    const md = `# Lei
**Art. 1º** Toda pessoa é capaz.`
    const chunks = parseArticles(md, SAMPLE_META, 'CC')
    expect(chunks[0].codigo).toBe('CC')
    expect(chunks[0].urn).toBe(SAMPLE_META.urn)
    expect(chunks[0].ementa_lei).toBe(SAMPLE_META.ementa)
    expect(chunks[0].fonte_url).toBe(SAMPLE_META.fonte)
    expect(chunks[0].baixado_em).toBe(SAMPLE_META.baixado_em)
  })
})

describe('parseArticles — variações de fonte (OCR, formatos mistos)', () => {
  it('aceita ordinal com letra "o" minúscula (OCR: "9o" em vez de "9º")', () => {
    const md = `# Lei
**Art. 9o** Texto do artigo com OCR ruim.

**Art. 10.** Texto normal.`
    const chunks = parseArticles(md, SAMPLE_META, 'LINDB')
    expect(chunks.map((c) => c.numero)).toEqual(['9', '10'])
  })

  it('aceita ordinal + letra sufixo combinados (Art. 8º-A)', () => {
    const md = `# Lei
**Art. 8º** Texto.

**Art. 8º-A.** Artigo acrescentado por lei posterior.

**Art. 9º** Próximo.`
    const chunks = parseArticles(md, SAMPLE_META, 'ECA')
    expect(chunks.map((c) => c.numero)).toEqual(['8', '8-A', '9'])
  })
})

describe('parseConstitutionDocument — CF sem frontmatter', () => {
  it('aceita documento sem YAML (exceção da constituicao.md do repo)', () => {
    const md = `# Constituição da República Federativa do Brasil de 1988

## TÍTULO I — DOS PRINCÍPIOS FUNDAMENTAIS

**Art. 1º** A República Federativa do Brasil...`
    const cfMeta = {
      titulo: 'Constituição da República Federativa do Brasil de 1988',
      tipo: 'Constituição',
      numero: '1988',
      data: '1988-10-05',
      versao_texto: 'compilada (texto vigente)',
      urn: 'urn:lex:br:federal:constituicao:1988-10-05;1988',
      fonte: 'https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm',
      baixado_em: '2026-10-13',
    }
    const { meta, chunks } = parseConstitutionDocument(md, 'CF', cfMeta)
    expect(meta.titulo).toContain('Constituição')
    expect(chunks).toHaveLength(1)
    expect(chunks[0].numero).toBe('1')
    expect(chunks[0].materia).toContain('TÍTULO I — DOS PRINCÍPIOS FUNDAMENTAIS')
  })
})

describe('parseLawDocument — integração', () => {
  it('aceita documento completo (frontmatter + corpo) e devolve chunks', () => {
    const md = `---
titulo: "Lei nº 10.406 de 10/01/2002"
tipo: "Lei Ordinária"
numero: "10406"
data: 2002-01-10
ementa: "Institui o Código Civil."
revogada: false
versao_texto: "compilada (texto vigente)"
urn: "urn:lex:br:federal:lei:2002-01-10;10406"
fonte: "https://normas.leg.br/?urn=urn:lex:br:federal:lei:2002-01-10;10406"
baixado_em: 2026-10-13
---
# Lei nº 10.406 de 10/01/2002

## PARTE GERAL

### TÍTULO I

**Art. 1º** Toda pessoa é capaz.`
    const { meta, chunks } = parseLawDocument(md, 'CC')
    expect(meta.numero).toBe('10406')
    expect(chunks).toHaveLength(1)
    expect(chunks[0].numero).toBe('1')
    expect(chunks[0].materia).toContain('PARTE GERAL')
  })
})
