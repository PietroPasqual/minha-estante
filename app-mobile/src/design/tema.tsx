import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Appearance, useColorScheme } from "react-native";

import { ESCOLHA_PADRAO, esquemaNativo, temaDe, type EscolhaDeTema } from "@/nucleo/aparencia";

import { cores, type NomeDeTema, type Paleta } from "./tokens";

type ValorDoTema = {
  nome: NomeDeTema;
  cor: Paleta;
  // A escolha da Aparência (Passo 12i, ADR 0045): "sistema", "claro" ou
  // "escuro". `escolher` muda o tema na hora e devolve a gravação no
  // aparelho, para a tela dizer quando ela falhou.
  escolha: EscolhaDeTema;
  escolher: (escolha: EscolhaDeTema) => Promise<void>;
};

const TemaContexto = createContext<ValorDoTema | null>(null);

const semGravar = async () => {};

export function ProvedorDeTema({
  children,
  escolhaInicial = ESCOLHA_PADRAO,
  gravar = semGravar,
}: {
  children: ReactNode;
  escolhaInicial?: EscolhaDeTema;
  gravar?: (escolha: EscolhaDeTema) => Promise<void>;
}) {
  const esquema = useColorScheme();
  const [escolha, setEscolha] = useState<EscolhaDeTema>(escolhaInicial);

  // O sistema desenha alertas, teclado e seletores no tema dele: dizer a
  // ele a escolha faz essas partes acompanharem o app.
  useEffect(() => {
    Appearance.setColorScheme(esquemaNativo(escolha));
  }, [escolha]);

  const escolher = useCallback(
    (nova: EscolhaDeTema) => {
      setEscolha(nova);
      return gravar(nova);
    },
    [gravar]
  );

  const nome = temaDe(escolha, esquema);
  const valor = useMemo<ValorDoTema>(
    () => ({ nome, cor: cores[nome], escolha, escolher }),
    [nome, escolha, escolher]
  );
  return <TemaContexto.Provider value={valor}>{children}</TemaContexto.Provider>;
}

export function useTema(): ValorDoTema {
  const valor = useContext(TemaContexto);
  if (!valor) throw new Error("useTema precisa estar dentro de <ProvedorDeTema>");
  return valor;
}
