// Guard contra open redirect: só permite caminhos relativos iniciados por "/"
// e que NÃO sejam protocol-relative ("//site-externo.com"). Usado pelo
// callback de auth para validar o ?next= antes de redirecionar.
export function isSafeRelativePath(path: string): boolean {
  if (!path) return false
  return path.startsWith('/') && !path.startsWith('//')
}
