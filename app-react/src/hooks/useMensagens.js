import { useEffect } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import { publicarMensagem } from "../lib/mensagensRecebidas";

// ---------- Aviso de mensagem nova ----------
// Assina as mensagens destinadas a você o tempo todo (não só com o chat
// aberto), para mostrar o aviso e o pontinho de não lida.
export function useMensagens() {
  // seletores: `nomes` nem era usado aqui (o efeito lê a versão atual com
  // getState() na hora do evento) e este hook mora no App, onde assinar o
  // estado inteiro redesenha a árvore a cada mudança
  const user = useStore((s) => s.user);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const marcarNaoLida = useStore((s) => s.marcarNaoLida);

  useEffect(() => {
    if (!user) return;

    const canal = sb
      .channel("msgs-" + user.id)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "mensagens", filter: `para=eq.${user.id}` },
        (payload) => {
          const de = payload.new.de;

          // ---------- publicar ANTES de qualquer `return` ----------
          // Esta é a única assinatura de `mensagens` do app agora: o
          // chat aberto lê daqui (ver lib/mensagensRecebidas.js), em vez
          // de abrir um segundo canal com o mesmo filtro.
          //
          // A ordem é o que faz a coisa funcionar. Logo abaixo há um
          // `return` para quando a conversa com essa pessoa já está
          // aberta — ele existe para não mostrar toast do que já está na
          // tela. Publicar depois dele entregaria mensagem só de quem
          // NÃO está com a conversa aberta, ou seja, exatamente ao
          // contrário de quem precisa receber.
          publicarMensagem(payload.new);

          const chat = useStore.getState().chatAberto;
          // se o chat com essa pessoa já está aberto, ele mesmo mostra
          if (chat && chat.tipo === "amigo" && chat.id === de) return;
          marcarNaoLida(de);
          const quem = (useStore.getState().nomes[de] || {}).nome || "um amigo";
          mostrarToast(`💬 Mensagem de ${quem}`);
        }
      )
      .subscribe();

    return () => sb.removeChannel(canal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
}
