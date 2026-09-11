import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";

import { cores, type NomeDeTema, type Paleta } from "./tokens";

type ValorDoTema = { nome: NomeDeTema; cor: Paleta };

const TemaContexto = createContext<ValorDoTema | null>(null);

export function ProvedorDeTema({ children }: { children: ReactNode }) {
  const esquema = useColorScheme();
  const nome: NomeDeTema = esquema === "dark" ? "escuro" : "claro";
  const valor = useMemo<ValorDoTema>(() => ({ nome, cor: cores[nome] }), [nome]);
  return <TemaContexto.Provider value={valor}>{children}</TemaContexto.Provider>;
}

export function useTema(): ValorDoTema {
  const valor = useContext(TemaContexto);
  if (!valor) throw new Error("useTema precisa estar dentro de <ProvedorDeTema>");
  return valor;
}
