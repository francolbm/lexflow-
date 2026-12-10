'use client'

import { createContext, useContext } from 'react'

// Itens de menu que dependem do usuário (calculados no servidor, no layout) e são lidos
// tanto pela sidebar do desktop quanto pela gaveta do mobile.
// hideClientes: true quando o usuário é assistant (regra 10/12/2026 — assistant não mexe com clientes).
interface NavFlags { showFiliais: boolean; showMinhaFilial?: boolean; hideClientes?: boolean }

const NavFlagsContext = createContext<NavFlags>({ showFiliais: false, showMinhaFilial: false, hideClientes: false })

export function NavFlagsProvider({ showFiliais, showMinhaFilial = false, hideClientes = false, children }: NavFlags & { children: React.ReactNode }) {
  return <NavFlagsContext.Provider value={{ showFiliais, showMinhaFilial, hideClientes }}>{children}</NavFlagsContext.Provider>
}

export const useNavFlags = () => useContext(NavFlagsContext)
