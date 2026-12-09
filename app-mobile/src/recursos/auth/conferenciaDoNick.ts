import { useEffect, useState } from "react";

import { problemaNoNick } from "@/nucleo/auth/nick";

// ---------- o @nick conferido enquanto se digita ----------
// Antes, o "já está em uso" só aparecia DEPOIS de tocar em "Criar conta",
// com o resto do formulário preenchido. Agora a regra local responde na
// hora, e a disponibilidade, uma pausa depois de a pessoa parar de digitar.
//
// - `vazio`: nada a dizer (inclui a sugestão ainda curta, vinda do nome);
// - `invalido`: a regra local recusou — sem rede;
// - `conferindo`: a pergunta ao servidor está no ar;
// - `livre` e `emUso`: a resposta;
// - `semResposta`: o servidor não respondeu, e o cadastro segue — a
//   reivindicação refaz a conferência com sessão (ver `cadastrar`).
export type EstadoDoNick =
  | { tipo: "vazio" }
  | { tipo: "invalido"; frase: string }
  | { tipo: "conferindo" }
  | { tipo: "livre" }
  | { tipo: "emUso" }
  | { tipo: "semResposta" };

export const PAUSA_DA_CONFERENCIA_MS = 400;

// A regra local, sem rede. A sugestão que vem do nome ainda curta ("an")
// não é erro de ninguém: a pessoa está digitando o NOME, e não o @nick.
export function estadoLocalDoNick(nick: string, sugerido: boolean): EstadoDoNick | null {
  if (!nick) return { tipo: "vazio" };
  if (sugerido && nick.length < 3) return { tipo: "vazio" };
  const problema = problemaNoNick(nick);
  return problema ? { tipo: "invalido", frase: problema } : null;
}

export function useConferenciaDoNick(
  nick: string,
  {
    ativo,
    sugerido,
    nickLivre,
    pausa = PAUSA_DA_CONFERENCIA_MS,
  }: {
    ativo: boolean;
    sugerido: boolean;
    nickLivre?: (nick: string) => Promise<boolean>;
    pausa?: number;
  }
): EstadoDoNick {
  const [resposta, setResposta] = useState<{ nick: string; estado: EstadoDoNick } | null>(null);
  const local = ativo ? estadoLocalDoNick(nick, sugerido) : { tipo: "vazio" as const };
  const perguntar = ativo && local === null && typeof nickLivre === "function";

  useEffect(() => {
    if (!perguntar || !nickLivre) return undefined;
    // A corrida da rede: a resposta de "ana" chegando depois da pergunta
    // de "ana_1" não pode pintar "ana_1" de livre. Cada efeito tem a sua
    // vez, e a limpeza a encerra.
    let vale = true;
    const relogio = setTimeout(() => {
      nickLivre(nick).then(
        (livre) => {
          if (vale) setResposta({ nick, estado: { tipo: livre ? "livre" : "emUso" } });
        },
        () => {
          if (vale) setResposta({ nick, estado: { tipo: "semResposta" } });
        }
      );
    }, pausa);
    return () => {
      vale = false;
      clearTimeout(relogio);
    };
  }, [nick, perguntar, nickLivre, pausa]);

  if (local) return local;
  if (!perguntar) return { tipo: "semResposta" };
  return resposta?.nick === nick ? resposta.estado : { tipo: "conferindo" };
}
