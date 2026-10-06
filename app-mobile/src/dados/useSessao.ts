import { useEffect, useState } from "react";

import { config } from "@/dados/config";
import { obterCliente } from "@/dados/supabase";

export type Sessao = { userId: string | null; email: string | null; pronto: boolean };

// ---------- três estados, e não dois ----------
// "Ainda não sei" é diferente de "não tem sessão". O `getSession` lê o cofre,
// que é assíncrono; com dois estados a tela de entrar apareceria por um
// instante em TODA abertura de quem já está logado — e piscar uma tela de
// login na cara de quem já entrou é o tipo de coisa que faz a pessoa achar
// que foi desconectada.
export function useSessao(): Sessao {
  // Sem configuração, não há cofre para perguntar: a resposta "sem sessão"
  // já é a definitiva, desde o primeiro desenho.
  const [sessao, setSessao] = useState<Sessao>(() => ({
    userId: null,
    email: null,
    pronto: !config.ok,
  }));

  useEffect(() => {
    if (!config.ok) return undefined;

    const cliente = obterCliente();
    let vivo = true;

    void cliente.auth.getSession().then(({ data }) => {
      if (!vivo) return;
      setSessao({
        userId: data.session?.user.id ?? null,
        email: data.session?.user.email ?? null,
        pronto: true,
      });
    });

    const { data } = cliente.auth.onAuthStateChange((_evento, nova) => {
      if (!vivo) return;
      setSessao({
        userId: nova?.user.id ?? null,
        email: nova?.user.email ?? null,
        pronto: true,
      });
    });

    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return sessao;
}
