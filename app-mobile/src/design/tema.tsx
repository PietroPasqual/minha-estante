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
import * as SystemUI from "expo-system-ui";

import { ESCOLHA_PADRAO, esquemaNativo, temaDe, type EscolhaDeTema } from "@/nucleo/aparencia";
import { registrar } from "@/seguranca/logger";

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

  // A janela nativa, atrás das telas, fica na cor do papel do tema (ADR
  // 0071). Sem isto ela é o branco ou o cinza padrão do Android, que
  // aparece numa transição ou quando o teclado empurra a tela. Na abertura,
  // antes de o código carregar, vale a cor fixa do `app.json`, a da
  // abertura. Falhar aqui não impede nada, mas é dito no log (regra 5).
  useEffect(() => {
    Promise.resolve()
      .then(() => SystemUI.setBackgroundColorAsync(cores[nome].paper))
      .catch((e: unknown) => registrar.aviso("não deu para pintar o fundo da janela", e));
  }, [nome]);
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
