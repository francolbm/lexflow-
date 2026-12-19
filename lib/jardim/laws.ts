const REPO = 'ctresb/leis'

export interface LawSource {
  codigo: string
  titulo: string
  githubPath: string
  rawUrlOf(sha: string): string
}

function law(codigo: string, titulo: string, githubPath: string): LawSource {
  return {
    codigo,
    titulo,
    githubPath,
    rawUrlOf(sha: string) {
      return `https://raw.githubusercontent.com/${REPO}/${sha}/${githubPath}`
    },
  }
}

// CF e ADCT moram no MESMO arquivo `constituicao.md` (não há arquivo separado no ctresb/leis).
// O ingest corta o markdown no header `# ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS`
// e emite cada metade com seu próprio `codigo`, pra não colidir no unique (codigo, numero).
export const LAWS_FASE_0: readonly LawSource[] = [
  law('CF', 'Constituição Federal', 'constituicao.md'),
  law('ADCT', 'Ato das Disposições Constitucionais Transitórias', 'constituicao.md'),
  law('LINDB', 'Lei de Introdução às Normas do Direito Brasileiro', 'federal/decretos-lei/1942/decreto-lei-4657-1942-09-04.md'),
  law('CC', 'Código Civil', 'federal/leis-ordinarias/2002/lei-10406-2002-01-10.md'),
  law('CPC', 'Código de Processo Civil', 'federal/leis-ordinarias/2015/lei-13105-2015-03-16.md'),
  law('CDC', 'Código de Defesa do Consumidor', 'federal/leis-ordinarias/1990/lei-8078-1990-09-11.md'),
  law('ECA', 'Estatuto da Criança e do Adolescente', 'federal/leis-ordinarias/1990/lei-8069-1990-07-13.md'),
  law('LBI', 'Lei Brasileira de Inclusão da Pessoa com Deficiência', 'federal/leis-ordinarias/2015/lei-13146-2015-07-06.md'),
  law('LLOC', 'Lei do Inquilinato (Locações)', 'federal/leis-ordinarias/1991/lei-8245-1991-10-18.md'),
  law('CLT', 'Consolidação das Leis do Trabalho', 'federal/decretos-lei/1943/decreto-lei-5452-1943-05-01.md'),
]
